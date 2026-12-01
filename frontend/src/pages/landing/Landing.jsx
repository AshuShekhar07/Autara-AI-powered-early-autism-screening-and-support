import React from 'react'
import { Link } from 'react-router-dom'
import { gsap } from 'gsap'
import { useScrollStory } from '../../lib/useScrollStory'
import Logo from '../../components/brand/Logo'
import { SiteHeader, SiteFooter } from './SiteChrome'
import './Landing.css'

const NAV = [
  { href: '#autism', label: 'Understanding autism' },
  { href: '#early', label: 'Why early' },
  { href: '#how', label: 'How it works' },
  { href: '#principles', label: 'Our principles' },
]

const SRC = {
  signs: 'https://www.cdc.gov/autism/signs-symptoms/index.html',
  data: 'https://www.cdc.gov/autism/data-research/index.html',
  actEarly: 'https://www.cdc.gov/act-early/',
  aap: 'https://publications.aap.org/pediatrics/article/145/1/e20193447/36917',
}

// Screening-window dial: a 0–36 month circle with 16–30 months highlighted
const R = 150
const C = 2 * Math.PI * R
const ARC = (C * (30 - 16)) / 36
const ARC_START = -(C * 16) / 36

// CDC ADDM Network — children identified with autism by age 8 (surveillance year → "1 in N")
const PREVALENCE = [
  { year: '2000', n: 150 }, { year: '2010', n: 68 }, { year: '2020', n: 36 }, { year: '2022', n: 31 },
]

const Source = ({ href, children }) => (
  <a className="lp-source" href={href} target="_blank" rel="noopener noreferrer">Source: {children} ↗</a>
)

function Picture({ name, alt, eager = false, className = '' }) {
  return (
    <picture className={className}>
      <source media="(max-width: 700px)" srcSet={`/images/${name}-sm.webp`} type="image/webp" />
      <img src={`/images/${name}-lg.webp`} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />
    </picture>
  )
}

/** Splits a sentence into words so it can "write itself" as you scroll (still one readable sentence without JS). */
const Words = ({ text }) => text.split(' ').map((w, i) => <span key={i} className="lp-word">{w} </span>)

const Icon = {
  clock: <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
  shield: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Zm-3 9 2 2 4-4" />,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />,
  book: <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Zm0 15A2.5 2.5 0 0 0 6.5 23H20v-5" />,
  check: <path d="m5 12 4.5 4.5L19 7" />,
}
const Svg = ({ d }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

/** Scroll story. Every animation is a gsap.from/fromTo, so with "reduce motion" the page is simply shown as is. */
function animate(root) {
  const q = gsap.utils.selector(root)

  // hero: photo settles, headline rises, giant wordmark slides up; on scroll the photo drifts and the wordmark lifts away
  gsap.timeline({ defaults: { ease: 'power3.out' } })
    .from(q('.lp-hero__media img'), { scale: 1.14, duration: 1.8, ease: 'power2.out' }, 0)
    .from(q('[data-hero-line]'), { yPercent: 110, duration: 1.05, stagger: 0.1 }, 0.15)
    .from(q('[data-hero-fade]'), { y: 16, opacity: 0, duration: 0.8, stagger: 0.08 }, 0.55)
    .from(q('.lp-hero__wordmark'), { yPercent: 40, opacity: 0, duration: 1.3 }, 0.35)
  gsap.to(q('.lp-hero__media img'), { yPercent: 10, ease: 'none', scrollTrigger: { trigger: q('.lp-hero')[0], start: 'top top', end: 'bottom top', scrub: true } })
  gsap.to(q('.lp-hero__wordmark'), { yPercent: -35, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: q('.lp-hero')[0], start: 'center center', end: 'bottom top', scrub: true } })

  // statement writes itself word by word as it scrolls through the screen
  gsap.fromTo(q('.lp-statement .lp-word'), { opacity: 0.14 }, {
    opacity: 1, stagger: 0.05, ease: 'none',
    scrollTrigger: { trigger: q('.lp-statement__text')[0], start: 'top 80%', end: 'bottom 45%', scrub: true },
  })

  // prevalence bars grow once
  q('.lp-bar__fill').forEach((bar) => {
    gsap.from(bar, { scaleX: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: bar, start: 'top 90%' } })
  })

  // chapters: picture frame opens up, picture settles; text rises in line by line
  q('.lp-chapter').forEach((chapter) => {
    const frame = chapter.querySelector('.lp-chapter__frame')
    const img = frame.querySelector('img')
    gsap.fromTo(frame, { clipPath: 'inset(12% 8% 12% 8% round 24px)' }, {
      clipPath: 'inset(0% 0% 0% 0% round 24px)', ease: 'none',
      scrollTrigger: { trigger: chapter, start: 'top 85%', end: 'top 25%', scrub: true },
    })
    gsap.fromTo(img, { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: chapter, start: 'top bottom', end: 'bottom top', scrub: true } })
    chapter.querySelectorAll('[data-reveal]').forEach((el) => {
      gsap.from(el, { y: 34, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } })
    })
  })

  // the screening-window ring draws itself
  gsap.fromTo(q('.lp-window__arc'), { attr: { 'stroke-dasharray': `0 ${C}` } }, {
    attr: { 'stroke-dasharray': `${ARC} ${C}` }, duration: 1.8, ease: 'power2.inOut',
    scrollTrigger: { trigger: q('.lp-window')[0], start: 'top 70%' },
  })
  gsap.from(q('.lp-window__core'), { scale: 0.7, opacity: 0, duration: 1.1, ease: 'back.out(1.4)', scrollTrigger: { trigger: q('.lp-window')[0], start: 'top 70%' } })

  // groups of cards rise one after another; solo blocks fade up
  q('[data-stagger]').forEach((group) => {
    gsap.from(group.children, { y: 44, opacity: 0, duration: 0.85, ease: 'power3.out', stagger: 0.1, scrollTrigger: { trigger: group, start: 'top 85%' } })
  })
  q('[data-reveal-solo]').forEach((el) => {
    gsap.from(el, { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } })
  })
}

/** Public landing page ("/"). Log in / sign up sit top-right and again at the end of the story. */
export default function Landing() {
  const { rootRef, scrollTo } = useScrollStory(animate)
  const jump = (id) => (e) => { e.preventDefault(); scrollTo(id) }

  return (
    <div className="lp" ref={rootRef}>
      <a href="#main" className="lp-skip">Skip to content</a>
      <SiteHeader links={NAV} onNav={scrollTo} overHero />

      <main id="main">
        {/* ── Hero: full-bleed photo, light headline, giant wordmark ── */}
        <section className="lp-hero" aria-labelledby="hero-h">
          <div className="lp-hero__media" aria-hidden="true">
            <Picture name="early-checkup" alt="" eager />
          </div>
          <div className="lp-hero__inner">
            <div className="lp-hero__top">
              <h1 id="hero-h" className="lp-hero__title">
                <span className="lp-line"><span data-hero-line>Early signs, noticed early.</span></span>
                <span className="lp-line"><span data-hero-line>Support that starts sooner.</span></span>
              </h1>
              <div className="lp-hero__cta" data-hero-fade>
                <Link to="/signup" className="lp-pill lp-pill--glass">Start a free screening</Link>
              </div>
            </div>
            <p className="lp-hero__aside" data-hero-fade>A calm first step for every family with a toddler.</p>
            <div className="lp-hero__wordmark" aria-hidden="true"><Logo size="clamp(5.5rem, 19vw, 17rem)" className="lp-giant" /></div>
          </div>
        </section>

        {/* ── Statement + quick facts ── */}
        <section className="lp-statement" aria-label="What Autara is">
          <p className="lp-statement__text">
            <Words text="Autara helps parents of toddlers aged 16–30 months complete a well-established autism screening questionnaire, keep simple notes on everyday moments, and share them with a clinician they trust." />
          </p>
          <div className="lp-statement__cta" data-reveal-solo>
            <Link to="/signup" className="lp-pill lp-pill--green">Get started</Link>
            <a href="#how" className="lp-pill lp-pill--outline" onClick={jump('#how')}>How it works</a>
          </div>
          <ul className="lp-features" data-stagger>
            <li><Svg d={Icon.clock} /><span>About 5 minutes,<br />20 yes/no questions</span></li>
            <li><Svg d={Icon.heart} /><span>Reviewed by a<br />clinician you choose</span></li>
            <li><Svg d={Icon.shield} /><span>Parental consent,<br />delete any time</span></li>
            <li><Svg d={Icon.book} /><span>Information from<br />sources you can check</span></li>
          </ul>
        </section>

        {/* ── Big number + CDC trend ── */}
        <section className="lp-figure" aria-labelledby="fig-h">
          <div className="lp-figure__num" data-reveal-solo>
            <p className="lp-small">Children identified with autism by age 8</p>
            <p id="fig-h" className="lp-figure__big">1<span> in </span>31</p>
            <p className="lp-small">CDC's U.S. monitoring network, 2022 data.</p>
          </div>
          <div className="lp-figure__chart">
            <p className="lp-small lp-figure__legend">Out of every 1,000 children</p>
            {PREVALENCE.map((p) => (
              <div key={p.year} className="lp-bar">
                <span className="lp-bar__label">{p.year}</span>
                <span className="lp-bar__track"><span className="lp-bar__fill" style={{ width: `${(1000 / p.n / 35) * 100}%` }} /></span>
                <span className="lp-bar__value">1 in {p.n}</span>
              </div>
            ))}
            <p className="lp-small">More children are being identified, partly because awareness and screening have improved. <Source href={SRC.data}>CDC</Source></p>
          </div>
        </section>

        {/* ── Chapter 01 ── */}
        <section id="autism" className="lp-chapter" aria-labelledby="ch1-h">
          <div className="lp-chapter__media"><div className="lp-chapter__frame">
            <Picture name="learning-through-play" alt="A smiling adult sits on a classroom floor building with wooden blocks alongside several toddlers." />
          </div></div>
          <div className="lp-chapter__text">
            <p className="lp-eyebrow" data-reveal>01 — Understanding autism</p>
            <h2 id="ch1-h" data-reveal>Every child develops in their own way.</h2>
            <p data-reveal>Autism spectrum disorder (ASD) is a developmental difference in how a child communicates, plays and relates to the
              people around them. It is a spectrum — every autistic child has their own mix of strengths and needs.</p>
            <p data-reveal>Some children show signs in their first year; for others, signs may not show until around two or later. They are easy
              to miss, because many children do some of these things some of the time. Signs the CDC lists include a child who:</p>
            <ul className="lp-checks" data-stagger>
              <li><Svg d={Icon.check} /><span>does not respond to their name by <strong>9 months</strong></span></li>
              <li><Svg d={Icon.check} /><span>uses few gestures, like waving goodbye, by <strong>12 months</strong></span></li>
              <li><Svg d={Icon.check} /><span>does not show you things they like by <strong>15 months</strong></span></li>
              <li><Svg d={Icon.check} /><span>does not point to show you something interesting by <strong>18 months</strong></span></li>
            </ul>
            <p className="lp-note" data-reveal>Noticing one of these is not a diagnosis. It is a reason to look a little closer — and to talk to your child's doctor.</p>
            <span data-reveal><Source href={SRC.signs}>CDC — Signs and Symptoms of Autism</Source></span>
          </div>
        </section>

        {/* ── Chapter 02 ── */}
        <section id="early" className="lp-chapter lp-chapter--flip" aria-labelledby="ch2-h">
          <div className="lp-chapter__media"><div className="lp-chapter__frame">
            <Picture name="care-together" alt="A parent and a doctor look at a tablet together with a young child sitting on the doctor's lap." />
          </div></div>
          <div className="lp-chapter__text">
            <p className="lp-eyebrow" data-reveal>02 — Why early screening matters</p>
            <h2 id="ch2-h" data-reveal>The earlier you notice, the sooner support can begin.</h2>
            <p data-reveal>A child's brain grows and changes very quickly in the first years of life. Research shows that support started early can
              make a real difference to how a child communicates, learns and connects.</p>
            <p data-reveal>Screening is not a diagnosis. It is a short, structured check that shows whether a closer look by a professional could
              help — so a parent's worries are heard early, instead of waiting.</p>
            <div className="lp-mini-stats" data-stagger>
              <div><strong>18 &amp; 24</strong><span>months — when the American Academy of Pediatrics recommends autism screening for every child</span></div>
              <div><strong>16–30</strong><span>months — the age range the M-CHAT-R/F™ questionnaire was designed for</span></div>
            </div>
            <span data-reveal><Source href={SRC.aap}>American Academy of Pediatrics (2020)</Source> · <Source href={SRC.actEarly}>CDC — Act Early</Source></span>
          </div>
        </section>

        {/* ── How it works: green band with cards ── */}
        <section id="how" className="lp-how" aria-labelledby="how-h">
          <div className="lp-how__head" data-reveal-solo>
            <div>
              <h2 id="how-h">How it works</h2>
              <p>Autara turns scattered worries and notes into something clear you can bring to a professional — with your clinician in charge at every step.</p>
            </div>
            <Link to="/signup" className="lp-pill lp-pill--white">Get started</Link>
          </div>
          <ol className="lp-how__cards" data-stagger>
            <li className="lp-card">
              <h3>Screen at home</h3>
              <div className="lp-card__art">
                <span className="lp-card__circle"><Picture name="learning-through-play" alt="" /></span>
                <span className="lp-chip lp-chip--tr"><b>Question 8</b> of 20<i className="lp-chip__bar"><i style={{ width: '40%' }} /></i></span>
                <span className="lp-chip lp-chip--bl lp-chip--green">Progress saved</span>
              </div>
              <p>Answer the 20 questions of the M-CHAT-R/F™ in about five minutes. Take a break any time — your place is kept.</p>
            </li>
            <li className="lp-card">
              <h3>Notice everyday patterns</h3>
              <div className="lp-card__art lp-card__art--chart" aria-hidden="true">
                <span className="lp-chip lp-chip--tr"><b>7</b> notes this week</span>
                <span className="lp-spark">{[30, 52, 40, 64, 48, 70, 58].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</span>
                <span className="lp-chip lp-chip--bl">Milestones · 18–24 mo</span>
              </div>
              <p>Log moments that stand out, follow milestones for your child's age, and see simple trends over the weeks.</p>
            </li>
            <li className="lp-card">
              <h3>Your clinician reviews</h3>
              <div className="lp-card__art">
                <span className="lp-card__circle"><Picture name="care-together" alt="" /></span>
                <span className="lp-chip lp-chip--tr lp-chip--green">Reviewed ✓</span>
                <span className="lp-chip lp-chip--bl">Notes added by your clinician</span>
              </div>
              <p>Invite a verified clinician or therapist. They review the result, add notes — and always have the final say.</p>
            </li>
            <li className="lp-card">
              <h3>Understand &amp; share</h3>
              <div className="lp-card__art">
                <span className="lp-card__circle"><Picture name="early-checkup" alt="" /></span>
                <span className="lp-chip lp-chip--tr">Report ready · PDF</span>
                <span className="lp-chip lp-chip--bl">Plain-language summary</span>
              </div>
              <p>Get a plain-language summary, download a report for appointments, and ask questions answered from approved sources.</p>
            </li>
          </ol>
        </section>

        {/* ── Screening window ── */}
        <section className="lp-window" aria-labelledby="win-h">
          <div className="lp-window__visual" aria-hidden="true">
            <svg className="lp-window__ring" viewBox="0 0 320 320">
              <circle cx="160" cy="160" r={R} className="lp-window__track" />
              <circle cx="160" cy="160" r={R} className="lp-window__ticks" />
              <circle cx="160" cy="160" r={R} className="lp-window__arc" strokeDasharray={`${ARC} ${C}`} strokeDashoffset={ARC_START} />
            </svg>
            <div className="lp-window__core"><span>Screening window</span><strong>16–30</strong><span>months</span></div>
            <div className="lp-window__tag"><span>Recommended at</span><strong>18 &amp; 24 mo</strong></div>
          </div>
          <div className="lp-window__text" data-reveal-solo>
            <p className="lp-small">The right time to check in</p>
            <h2 id="win-h" className="lp-window__big">18 <span>&amp;</span> 24<small> months</small></h2>
            <p>Doctors recommend an autism screening for every child at 18 and 24 months, alongside regular developmental check-ups.
              Autara makes it easy to do at home, keep the result, and take it to your next appointment.</p>
            <Link to="/signup" className="lp-pill lp-pill--dark">Start a screening</Link>
          </div>
        </section>

        {/* ── Principles ── */}
        <section id="principles" className="lp-principles" aria-labelledby="pr-h">
          <div className="lp-principles__head" data-reveal-solo>
            <p className="lp-eyebrow">Our principles</p>
            <h2 id="pr-h">Built to be trusted by families and clinicians.</h2>
          </div>
          <div className="lp-principles__grid" data-stagger>
            <article><Svg d={Icon.book} /><h3>A screening aid, never a diagnosis</h3><p>Results show a risk level from the questionnaire's published scoring rules. Only a qualified professional can diagnose.</p></article>
            <article><Svg d={Icon.shield} /><h3>Parental consent first</h3><p>A parent or legal guardian creates the account, gives recorded consent, and decides who sees their child's information.</p></article>
            <article><Svg d={Icon.heart} /><h3>Clinicians stay in charge</h3><p>AI-assisted summaries reach families only after a clinician has reviewed and approved them.</p></article>
            <article><Svg d={Icon.check} /><h3>Sources you can check</h3><p>Information comes from approved public-health sources, and every answer shows where it came from.</p></article>
          </div>
        </section>

        {/* ── Final call to action ── */}
        <section className="lp-cta" aria-labelledby="cta-h">
          <div className="lp-cta__inner" data-reveal-solo>
            <h2 id="cta-h">Help Autara help you understand your child, early.</h2>
            <p>Free to use. Getting started takes about five minutes.</p>
            <div className="lp-cta__buttons">
              <Link to="/signup" className="lp-pill lp-pill--white">Create an account</Link>
              <Link to="/login" className="lp-pill lp-pill--outline-white">Log in</Link>
            </div>
            <p className="lp-cta__fine">Accounts are created by a parent or legal guardian, whose consent is recorded. See our{' '}
              <Link to="/privacy">Privacy notice</Link>, <Link to="/terms">Terms</Link> and <Link to="/disclaimer">Medical disclaimer</Link>.</p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
