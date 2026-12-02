"""Ask Autara: guardrails → retrieve → answer strictly from sources → validate → respond."""
from __future__ import annotations

import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app import config, safety
from app.assistant import excerpts, guardrails
from app.insights.generator import load_prompt
from app.llm.base import LLMError
from app.rag import retriever
from app.rag.retriever import Chunk

PROMPT_NAME = "ask_v1"
log = logging.getLogger("autara.ask")

MIN_WRITER_S = 6.0     # not worth calling the writer with less time than this left: show the quotes instead
MIN_REPAIR_S = 9.0     # same for the "your answer was rejected, try again" second call


def _call_writer(provider, system: str, prompt: str, deadline: float | None) -> str:
    """provider.generate_json, but never past `deadline` (time.monotonic()). The Node backend stops waiting for Ask after
    30 s and then shows a scary 'not available' message, so we stop earlier and let the caller fall back to quotes."""
    if deadline is None:
        return provider.generate_json(system, prompt)
    remaining = deadline - time.monotonic()
    if remaining < MIN_WRITER_S:
        raise LLMError("LLM_TIMEOUT", "Not enough time left to call the writer.")
    pool = ThreadPoolExecutor(max_workers=1)
    try:
        future = pool.submit(provider.generate_json, system, prompt)
        try:
            return future.result(timeout=remaining)
        except FutureTimeout as exc:
            raise LLMError("LLM_TIMEOUT", f"The writer did not answer within {remaining:.0f} s.") from exc
    finally:
        pool.shutdown(wait=False)


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DomainContext(_Strict):
    label: str
    atRiskCount: int
    totalItems: int


class ChildContext(_Strict):
    """Only the latest REVIEWED screening's tier and flagged areas. No name, no dates, no free text."""
    riskTier: Literal["low", "medium", "high"]
    ageMonths: int | None = None
    domains: list[DomainContext] = Field(default_factory=list)


class AskRequest(_Strict):
    question: str = Field(min_length=1, max_length=500)
    context: ChildContext | None = None


class SourceOut(BaseModel):
    title: str
    publisher: str
    url: str
    version: str
    page: int | None = None
    section: str = ""


class AskResponse(BaseModel):
    answer: str
    sources: list[SourceOut] = Field(default_factory=list)   # always present (possibly empty)
    guardrail: str | None = None
    promptVersion: str = PROMPT_NAME
    model: str = ""
    contextUsed: bool | None = None   # False when the answer ignored the child's screening context (sources-only mode)
    fallbackReason: str | None = None  # why a model could not answer (rate limit, invalid reply…); shown by the eval tools, no secrets


def _source(c: Chunk) -> SourceOut:
    return SourceOut(title=c.source, publisher=c.publisher, url=c.url, version=c.version, page=c.page, section=c.section)


def _user_prompt(req: AskRequest, chunks: list[Chunk]) -> str:
    ctx = ""
    if req.context:
        flagged = [f"{d.label}: {d.atRiskCount} of {d.totalItems} answers flagged" for d in req.context.domains if d.atRiskCount]
        ctx = ("CHILD CONTEXT (screening result only, not a diagnosis): questionnaire risk tier = "
               f"{req.context.riskTier}; " + ("; ".join(flagged) if flagged else "no areas flagged") + "\n\n")
    refs = "\n\n".join(f"[R{i}] {c.label()}\n{c.text}" for i, c in enumerate(chunks, 1))
    return f"{ctx}REFERENCE MATERIAL:\n{refs}\n\nQUESTION:\n{req.question}\n\nRespond with the JSON object now."


def _validate(raw: str, n_chunks: int) -> tuple[dict | None, str]:
    try:
        data = json.loads(raw.strip().removeprefix("```json").removesuffix("```").strip())
        answer = data["answer"]
        can = bool(data["canAnswer"])
        cites = data.get("citations", [])
        assert isinstance(answer, str) and isinstance(cites, list)
    except Exception:
        return None, "INVALID_JSON"
    valid_labels = {f"R{i}" for i in range(1, n_chunks + 1)}
    cites = [str(c).strip("[] ") for c in cites]
    if any(c not in valid_labels for c in cites):
        return None, "UNKNOWN_CITATION"
    if can and not cites:
        return None, "NO_CITATION"
    if safety.find_banned(answer):
        return None, "BANNED_PHRASE"
    if safety.DOSING_OUTPUT.search(answer):
        return None, "DOSING_CONTENT"
    return {"answer": answer.strip(), "canAnswer": can, "citations": cites}, ""


SOURCES_ONLY_PROMPT = "sources_only_v1"


def _backup(req: AskRequest, backup_retrieve=None, use_llm: bool = False, llm_provider=None, deadline: float | None = None) -> AskResponse | None:
    """Backup answer. Passages are always found with the LOCAL index (no key, no quota). Then, if allowed and
    configured, the backup writer (Groq, Ollama…) writes the answer from them (same prompt and validator as Gemini); if it is missing,
    down or its answer fails validation, the passages are shown as word-for-word quotes instead.

    Returns None when the backup index has not been built or the local model cannot run, so the caller can
    fall back to the plain "unavailable" message.
    """
    from app.llm import factory
    from app.rag import store

    if store.corpus_size(backup=True) == 0:
        return None
    try:
        chunks = (backup_retrieve or (lambda q: retriever.retrieve(q, backup=True)))(req.question)
    except LLMError:
        return None
    if not chunks:
        return AskResponse(answer=guardrails.DONT_KNOW_MESSAGE, sources=[], guardrail="no_answer",
                           model="local-sources-only", promptVersion=SOURCES_ONLY_PROMPT, contextUsed=False)

    fallback_reason = None
    if use_llm and (llm_provider or config.backup_llm_api_key()):
        try:
            provider = llm_provider or factory.get_backup_llm_provider()
        except LLMError:
            provider = None
        if provider:
            # another company sees only the question and public passages: the child's screening context is NOT sent
            # only the best few passages: a free plan limits tokens per minute, and weaker matches add noise
            try:
                written = _generate_answer(AskRequest(question=req.question), chunks[:config.backup_max_passages()], provider, deadline)
            except Exception as exc:  # noqa: BLE001 - whatever goes wrong with the writer must never become a server error
                log.exception("backup writer failed unexpectedly")
                written = AskResponse(answer=guardrails.FAILED_MESSAGE, sources=[], guardrail="unavailable",
                                      fallbackReason=f"writer error: {type(exc).__name__}")
            if written.guardrail not in ("unavailable", "validation_failed"):
                written.contextUsed = False
                return written
            fallback_reason = written.fallbackReason
            log.warning("Ask fell back to quoted passages: %s", fallback_reason)

    used = excerpts.pick(chunks, req.question, config.backup_max_passages())
    if not used:
        return AskResponse(answer=guardrails.DONT_KNOW_MESSAGE, sources=[], guardrail="no_answer",
                           model="local-sources-only", promptVersion=SOURCES_ONLY_PROMPT, contextUsed=False)
    unique = list({(c.source, c.page, c.section): c for c, _ in used}.values())
    return AskResponse(answer=excerpts.compose(used), sources=[_source(c) for c in unique], guardrail="sources_only",
                       model="local-sources-only", promptVersion=SOURCES_ONLY_PROMPT, contextUsed=False, fallbackReason=fallback_reason)


def ask(req: AskRequest, provider=None, retrieve=None, backup_retrieve=None, llm_provider=None) -> AskResponse:
    """ASK_MODE=auto (default): Gemini, then the backup writer if a key is set, then quoted passages. backup: skip Gemini
    completely (zero Gemini quota). local: quoted passages only, fully offline. gemini: Gemini only, no backup."""
    blocked = guardrails.pre_check(req.question)
    if blocked:
        return AskResponse(answer=blocked[1], sources=[], guardrail=blocked[0])

    unavailable = AskResponse(answer=guardrails.FAILED_MESSAGE, sources=[], guardrail="unavailable")
    deadline = time.monotonic() + config.ask_time_budget_s()
    mode = config.ask_mode()
    if mode == "local":
        return _backup(req, backup_retrieve) or unavailable
    if mode == "backup":
        return _backup(req, backup_retrieve, use_llm=True, llm_provider=llm_provider, deadline=deadline) or unavailable

    response = _ask_with_model(req, provider, retrieve)
    # "no_sources" counts too: the main index may be empty only because embedding it needed the key that just failed
    if mode == "auto" and response.guardrail in ("unavailable", "no_sources"):
        return _backup(req, backup_retrieve, use_llm=True, llm_provider=llm_provider, deadline=deadline) or response
    return response


def _ask_with_model(req: AskRequest, provider=None, retrieve=None) -> AskResponse:
    from app.llm.factory import get_provider

    retrieve = retrieve or retriever.retrieve
    try:
        chunks = retrieve(req.question)   # returns [] for an empty corpus WITHOUT needing an API key
    except LLMError:
        return AskResponse(answer=guardrails.FAILED_MESSAGE, sources=[], guardrail="unavailable")

    if not chunks:
        from app.rag import store
        if store.corpus_size() == 0:
            return AskResponse(answer=guardrails.NO_SOURCES_MESSAGE, sources=[], guardrail="no_sources")
        return AskResponse(answer=guardrails.DONT_KNOW_MESSAGE, sources=[], guardrail="no_answer")

    try:
        provider = provider or get_provider()
    except LLMError:
        return AskResponse(answer=guardrails.FAILED_MESSAGE, sources=[], guardrail="unavailable")

    return _generate_answer(req, chunks, provider)


def _generate_answer(req: AskRequest, chunks: list[Chunk], provider, deadline: float | None = None) -> AskResponse:
    """Asks the model to answer ONLY from the passages, validates the JSON (one repair retry), builds the response."""
    system = load_prompt(PROMPT_NAME)
    user = _user_prompt(req, chunks)
    reason = ""
    for attempt in range(2):
        if attempt == 1 and deadline is not None and deadline - time.monotonic() < MIN_REPAIR_S:
            break    # no time for a second try: the caller shows the quotes instead
        prompt = user if attempt == 0 else user + f"\n\nYour previous answer was rejected ({reason}). Return corrected JSON."
        try:
            raw = _call_writer(provider, system, prompt, deadline)
        except LLMError as exc:
            return AskResponse(answer=guardrails.FAILED_MESSAGE, sources=[], guardrail="unavailable", fallbackReason=f"{exc.code}: {str(exc)[:160]}")
        parsed, reason = _validate(raw, len(chunks))
        if parsed:
            if not parsed["canAnswer"]:
                return AskResponse(answer=guardrails.DONT_KNOW_MESSAGE, sources=[], guardrail="no_answer", model=provider.model)
            cited = [chunks[int(c[1:]) - 1] for c in parsed["citations"]]
            unique = list({(c.source, c.page, c.section): c for c in cited}.values())
            return AskResponse(answer=parsed["answer"], sources=[_source(c) for c in unique], model=provider.model)
    return AskResponse(answer=guardrails.FAILED_MESSAGE, sources=[], guardrail="validation_failed", model=provider.model, fallbackReason=f"validation: {reason}")
