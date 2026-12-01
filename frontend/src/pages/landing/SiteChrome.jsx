import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../../components/brand/Logo'
import { useAuth } from '../../context/AuthContext'
import { homeRouteFor } from '../../lib/roles'

/**
 * Header + footer shared by the public pages (landing, privacy, terms, disclaimer).
 * Props (header): links [{ href: '#id', label }], onNav(href) for in-page smooth scrolling.
 */
export function SiteHeader({ links = [], onNav, overHero = false }) {
  const { user, role, verified } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`lp-header${scrolled ? ' lp-header--solid' : overHero ? ' lp-header--over' : ''}`}>
      <div className="lp-header__inner">
        <Link to="/" className="lp-header__brand" aria-label="Autara home">
          <Logo size={30} />
        </Link>
        {links.length > 0 && (
          <nav className="lp-header__nav" aria-label="Page sections">
            {links.map((l) => (
              <a key={l.href} href={l.href} onClick={(e) => { if (onNav) { e.preventDefault(); onNav(l.href) } }}>{l.label}</a>
            ))}
          </nav>
        )}
        <div className="lp-header__actions">
          {user && role ? (
            <Link to={homeRouteFor(role, verified)} className="lp-pill lp-pill--dark lp-pill--sm">Open dashboard</Link>
          ) : (
            <>
              <Link to="/login" className="lp-pill lp-pill--outline lp-pill--sm lp-header__login">Log in</Link>
              <Link to="/signup" className="lp-pill lp-pill--dark lp-pill--sm">Get started</Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export function SiteFooter() {
  const year = new Date().getFullYear()
  return (
    <footer className="lp-footer">
      <div className="lp-footer__inner">
        <div className="lp-footer__brand">
          <Logo size={34} />
          <p>Early support, together. A calm place for families to notice early, understand more and work with the professionals they trust.</p>
        </div>
        <nav className="lp-footer__col" aria-label="Autara">
          <h2>Autara</h2>
          <Link to="/#how">How it works</Link>
          <Link to="/signup">Create an account</Link>
          <Link to="/login">Log in</Link>
        </nav>
        <nav className="lp-footer__col" aria-label="Legal">
          <h2>Legal</h2>
          <Link to="/privacy">Privacy notice</Link>
          <Link to="/terms">Terms of use</Link>
          <Link to="/disclaimer">Medical disclaimer</Link>
        </nav>
        <nav className="lp-footer__col" aria-label="Sources">
          <h2>Trusted sources</h2>
          <a href="https://www.cdc.gov/autism/signs-symptoms/index.html" target="_blank" rel="noopener noreferrer">CDC · Signs of autism</a>
          <a href="https://www.cdc.gov/act-early/" target="_blank" rel="noopener noreferrer">CDC · Learn the Signs. Act Early.</a>
          <a href="https://publications.aap.org/pediatrics/article/145/1/e20193447/36917" target="_blank" rel="noopener noreferrer">AAP · Clinical report (2020)</a>
          <a href="https://mchatscreen.com/" target="_blank" rel="noopener noreferrer">Official M-CHAT™ site</a>
        </nav>
      </div>
      <div className="lp-footer__legal">
        <p><strong>Medical disclaimer.</strong> Autara is a screening aid and information tool. It does not diagnose, treat or give medical advice, and it is not a substitute for a qualified healthcare professional. <strong>In an emergency, call 112.</strong></p>
        <p><strong>Consent.</strong> A child's information is collected and used only with the verifiable consent of their parent or legal guardian, in line with India's Digital Personal Data Protection Act, 2023. Parents can see, correct and delete it at any time.</p>
        <p>M-CHAT-R/F™ © 2009 Diana Robins, Deborah Fein &amp; Marianne Barton. Information on this site is drawn from public sources named on each page.</p>
        <p className="lp-footer__copy">© {year} Autara · Student research prototype · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link> · <Link to="/disclaimer">Disclaimer</Link></p>
      </div>
    </footer>
  )
}
