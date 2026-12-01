import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { SiteHeader, SiteFooter } from '../landing/SiteChrome'
import '../landing/Landing.css'

const UPDATED = '1 December 2026'
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL || ''
const Contact = () => (CONTACT
  ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
  : <span>the Autara team (contact address to be published here)</span>)

function Doc({ title, children }) {
  useEffect(() => { window.scrollTo(0, 0); document.title = `${title} · Autara` }, [title])
  return (
    <div className="lp">
      <SiteHeader />
      <main id="main" className="lp-doc">
        <h1>{title}</h1>
        <p className="lp-doc__meta">Last updated {UPDATED}</p>
        <div className="lp-doc__notice">
          Autara is a <strong>student research prototype</strong>. This document explains, in plain language, how it works today.
          It has not yet been reviewed by a lawyer and will be updated before Autara is used in clinical practice.
        </div>
        {children}
      </main>
      <SiteFooter />
    </div>
  )
}

export function PrivacyNotice() {
  return (
    <Doc title="Privacy notice">
      <h2>Who this is for</h2>
      <p>This notice explains what information Autara collects, why, who can see it and the choices you have. It is written with India's
        Digital Personal Data Protection Act, 2023 (DPDP Act) and its Rules in mind.</p>

      <h2>Consent from a parent or legal guardian</h2>
      <p>Autara is used by adults. A child's information is entered only by their parent or legal guardian, who must confirm when creating
        the account that they are the child's parent or guardian and that they consent to Autara processing the child's information as
        described here. We record when this consent was given. You can withdraw consent at any time by deleting the child or your account
        (see "Your choices").</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your name, email address, account type and — for therapists and clinicians — organisation and licence/registration number.</li>
        <li><strong>Your child:</strong> name, date of birth and (optionally) sex.</li>
        <li><strong>What you add:</strong> screening answers and results, behaviour-log entries, milestone check-ins and who is on your child's care team.</li>
        <li><strong>What professionals add:</strong> session notes, review notes, any change to a risk level (with the reason), and AI-assisted summaries they approve.</li>
        <li><strong>Shared reports:</strong> when you (or a clinician) share a report with a professional on the care team, we keep a fixed PDF copy for them (result and behaviour summary, plus the individual behaviour entries only if you tick that box — never your written notes).</li>
        <li><strong>Security records:</strong> a log of sensitive actions (for example "screening reviewed", "account deleted") holding ids and counts only — no child details.</li>
      </ul>
      <p>Questions typed into Ask Autara are used to find an answer and are not saved to your account.</p>

      <h2>Why we use it</h2>
      <ul>
        <li>To run the screening, show results and keep your child's records in one place.</li>
        <li>To share information with the professionals <em>you</em> add to your child's care team, and only them.</li>
        <li>To keep the service secure, prevent misuse and meet legal obligations.</li>
      </ul>
      <p>We do not sell personal data, show advertising or use your child's information to train AI models.</p>

      <h2>Who can see it</h2>
      <ul>
        <li><strong>You</strong> — everything about your own children.</li>
        <li><strong>Professionals on the care team</strong> — only children whose parent added them, and only after an administrator has verified their account.</li>
        <li><strong>Administrators</strong> — account details needed to verify professionals, and anonymised totals. They cannot open any child's records.</li>
      </ul>

      <h2>Service providers we rely on</h2>
      <ul>
        <li><strong>Google Firebase</strong> — sign-in and email confirmation.</li>
        <li><strong>MongoDB Atlas</strong> — the database where records are stored.</li>
        <li><strong>Render</strong> — hosting for the website and servers.</li>
        <li><strong>An AI text service (currently Groq)</strong> — writes Ask Autara answers from approved public sources, and drafts clinician summaries
          from de-identified screening answers and behaviour categories (no names). Drafts reach families only after a clinician approves them.</li>
      </ul>
      <p>These providers may store data on servers outside India. They process it only to provide their service to Autara.</p>

      <h2>How long we keep it</h2>
      <p>We keep your information while your account is open. When you delete a child or your account, their records are permanently deleted.
        Security records (ids and counts only) are kept to show the deletion happened.
        Shared report copies are deleted when access is taken back, when the professional leaves the care team, or when the child or either account is deleted.
        Reports are shared only with verified professionals on your child's care team — never by email attachment.</p>

      <h2>Your choices and rights</h2>
      <ul>
        <li><strong>See and correct</strong> your and your child's information in the app at any time.</li>
        <li><strong>Delete a child</strong> (Child profile → Delete this child) or <strong>delete your account</strong> (Account settings → Delete my account).</li>
        <li><strong>Remove a professional</strong> from your child's care team at any time.</li>
        <li><strong>Take back a shared report</strong> (Reports → Share with care team → Take back access). The copy is deleted straight away.</li>
        <li><strong>Ask a question or raise a concern</strong> by contacting <Contact />. If you are not satisfied, you may complain to the Data Protection Board of India.</li>
      </ul>

      <h2>Keeping it safe</h2>
      <p>Connections are encrypted, every request is checked against your role, professionals must be verified, sensitive actions are recorded,
        and administrators cannot see individual children's records. No system is perfectly secure; if a breach affecting you happens, we will tell you.</p>

      <h2>Changes</h2>
      <p>If this notice changes in a way that matters, we will tell you in the app before the change applies.</p>
    </Doc>
  )
}

export function TermsOfUse() {
  return (
    <Doc title="Terms of use">
      <h2>What Autara is</h2>
      <p>Autara is a free screening-support and record-keeping tool for families of young children and the professionals they choose to work with.
        It is a student research prototype. Read the <Link to="/disclaimer">medical disclaimer</Link> — Autara does not diagnose or give medical advice.</p>

      <h2>Who can use it</h2>
      <ul>
        <li>You must be 18 or older.</li>
        <li>You may add a child only if you are their parent or legal guardian and you consent to their information being processed as described in the <Link to="/privacy">privacy notice</Link>.</li>
        <li>Therapists and clinicians must give accurate professional details; their accounts stay limited until an administrator verifies them.</li>
      </ul>

      <h2>Using it responsibly</h2>
      <ul>
        <li>Keep your login private and tell us if you think someone else used it.</li>
        <li>Enter information honestly and avoid unnecessary identifying details in free-text notes.</li>
        <li>Do not try to access information about children who are not yours or not on your care team, or to disrupt the service.</li>
        <li>Professionals remain fully responsible for their own clinical judgement and for following their professional rules.</li>
      </ul>

      <h2>The questionnaire</h2>
      <p>The M-CHAT-R/F™ is © 2009 Diana Robins, Deborah Fein and Marianne Barton and is used unchanged, with its copyright notice. It may not be copied or reused from Autara.</p>

      <h2>No guarantee</h2>
      <p>Autara is provided "as is". We work to keep it accurate and available, but we cannot promise it will always be error-free or online.
        To the extent the law allows, we are not liable for decisions made using Autara — always confirm with a qualified professional.</p>

      <h2>Ending your use</h2>
      <p>You can delete your account at any time. We may suspend accounts that break these terms or put others at risk.</p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of India. Questions: <Contact />.</p>
    </Doc>
  )
}

export function MedicalDisclaimer() {
  return (
    <Doc title="Medical disclaimer">
      <h2>A screening aid, not a diagnosis</h2>
      <p>Autara helps parents complete the M-CHAT-R/F™ questionnaire and organise observations. A screening result shows whether a closer look
        by a qualified professional may help. <strong>It cannot confirm or rule out autism.</strong> Only a qualified clinician can make a diagnosis after a full assessment.</p>

      <h2>Not medical advice</h2>
      <p>Information on Autara — including milestone guidance, Ask Autara answers and summaries — is general information drawn from named public sources.
        It does not replace advice from your child's doctor. Never delay seeking care, or ignore professional advice, because of something you read here.</p>

      <h2>AI-assisted content</h2>
      <p>Some text is drafted with the help of AI. Ask Autara answers only from approved reference material and shows its sources; if it cannot answer from
        them it says so. Summaries about a child are shown to families only after a clinician has reviewed and approved them. AI can still make mistakes.</p>

      <h2>Professionals on Autara</h2>
      <p>Administrators check the details professionals provide before verifying them, but Autara does not employ them and does not create a doctor–patient
        relationship. You choose who joins your child's care team.</p>

      <h2>No treatment claims</h2>
      <p>Autara does not offer, sell or recommend any treatment, medicine or therapy, and never claims to cure anything.</p>

      <h2>Emergencies</h2>
      <p><strong>If your child is unwell or in danger, call 112 or go to the nearest hospital.</strong> Autara is not monitored for emergencies.</p>
    </Doc>
  )
}
