"""The Render/Docker build must receive the approved reference documents, or the offline index is built empty and
Ask Autara can only reply "I couldn't put together a reliable answer"."""
import fnmatch
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _ignored(rel_path: str) -> bool:
    """Docker's rule: the last matching pattern wins; a leading '!' re-includes."""
    ignored = False
    for raw in (ROOT / ".dockerignore").read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        negate = line.startswith("!")
        pattern = line[1:] if negate else line
        if fnmatch.fnmatchcase(rel_path, pattern) or rel_path.startswith(pattern.rstrip("/") + "/"):
            ignored = not negate
    return ignored


def test_approved_documents_reach_the_image_build():
    for name in ("knowledge/sources.yaml", "knowledge/LTSAE_Developmental-Monitoring_508c.pdf",
                 "knowledge/autara-product-help.md", "knowledge/cdc-developmental-screening-page.md",
                 "knowledge/anything-else.txt"):
        assert not _ignored(name), f"{name} is excluded from the Docker build context (.dockerignore)"


def test_secrets_and_local_state_stay_out_of_the_image():
    for name in (".env", "storage/chroma/chroma.sqlite3", "tests/test_x.py"):
        assert _ignored(name), f"{name} should be excluded from the Docker build context"


def test_every_listed_document_that_is_committed_exists():
    import yaml
    listed = [s["file"] for s in yaml.safe_load((ROOT / "knowledge" / "sources.yaml").read_text())["sources"]]
    present = [f for f in listed if (ROOT / "knowledge" / f).exists()]
    assert present, "no approved document is present in ai-service/knowledge"
