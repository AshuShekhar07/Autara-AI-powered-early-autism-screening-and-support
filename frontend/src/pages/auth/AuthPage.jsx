import React, { useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { homeRouteFor } from '../../lib/roles'
import AuthToggle from '../../components/auth/AuthToggle'
import Logo from '../../components/brand/Logo'
import LoginForm  from './LoginForm'
import SignupForm from './SignupForm'
import './AuthPage.css'

/**
 * AuthPage — the single entry point for authentication.
 *
 * URL-aware: /signup (or ?tab=signup) opens the signup form directly.
 */
export default function AuthPage() {
  const [searchParams] = useSearchParams()
  const { pathname, state } = useLocation()
  // /signup and /login?tab=signup both open the signup form.
  const initialTab = pathname === '/signup' || searchParams.get('tab') === 'signup' ? 'signup' : 'login'
  const [activeTab, setActiveTab] = useState(initialTab)
  const { user, role, verified, loading } = useAuth()

  // Already signed in (and profile loaded) → go straight to the role's home.
  if (!loading && user && role) return <Navigate to={homeRouteFor(role, verified)} replace />

  return (
    <div className="auth-split">
    <aside className="auth-visual" aria-label="About Autara">
      <picture>
        <source media="(max-width: 700px)" srcSet="/images/learning-through-play-sm.webp" type="image/webp" />
        <img src="/images/learning-through-play-lg.webp" alt="" />
      </picture>
      <div className="auth-visual__content">
        <Link to="/" className="auth-visual__back">← Back to home</Link>
        <p className="auth-visual__title">Notice early.<br />Understand more.<br />Support better.</p>
        <ul className="auth-visual__points">
          <li>A screening aid, never a diagnosis</li>
          <li>Your clinician has the final say</li>
          <li>Your consent, your data — delete any time</li>
        </ul>
      </div>
    </aside>
    <main className="auth-page" id="main-content">
      {/* Skip-to-content anchor target */}
      <a href="#auth-card" className="skip-link">Skip to sign-in form</a>

      {/* Logo + wordmark */}
      <Link to="/" className="auth-page__brand" aria-label="Autara home" style={{ textDecoration: 'none' }}>
        <div className="auth-page__wordmark">
          <h1 className="auth-page__name"><Logo size={46} /></h1>
          <span className="auth-page__tagline">Early Support &amp; Guidance</span>
        </div>
      </Link>

      {/* Card */}
      <section
        className="auth-card"
        id="auth-card"
        aria-label={activeTab === 'login' ? 'Log in' : 'Create an account'}
      >
        {state?.accountDeleted && (
          <div className="status-box status-box--ok" role="status" style={{ marginBottom: 16 }}>
            Your account and its data have been deleted.
          </div>
        )}
        <AuthToggle activeTab={activeTab} onChange={setActiveTab} />

        <div
          id={`auth-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`auth-tab-${activeTab}`}
        >
          {activeTab === 'login' ? <LoginForm /> : <SignupForm />}
        </div>
      </section>

      {/* Footer note */}
      <p className="auth-page__footer">
        {activeTab === 'login'
          ? <>No account yet?{' '}
              <button
                type="button"
                className="auth-page__switch-btn"
                onClick={() => setActiveTab('signup')}
              >Sign up</button>
            </>
          : <>Already have an account?{' '}
              <button
                type="button"
                className="auth-page__switch-btn"
                onClick={() => setActiveTab('login')}
              >Log in</button>
            </>
        }
      </p>
    </main>
    </div>
  )
}
