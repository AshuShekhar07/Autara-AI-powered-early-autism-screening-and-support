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

  const isLogin = activeTab === 'login'

  return (
    <div className="auth-split">
      <aside className="auth-visual" aria-label="About Autara">
        <picture>
          <source media="(max-width: 700px)" srcSet="/images/early-checkup-sm.webp" type="image/webp" />
          <img src="/images/early-checkup-lg.webp" alt="" />
        </picture>
        <div className="auth-visual__content">
          <Link to="/" className="auth-visual__back">← Back to home</Link>
          <div className="auth-visual__bottom">
            <p className="auth-visual__title">Notice early.<br />Understand more.<br />Support better.</p>
            <ul className="auth-visual__points">
              <li>A screening aid, never a diagnosis</li>
              <li>Your clinician has the final say</li>
              <li>Your consent, your data — delete any time</li>
            </ul>
          </div>
        </div>
      </aside>

      <main className="auth-page" id="main-content">
        {/* Skip-to-content anchor target */}
        <a href="#auth-card" className="skip-link">Skip to sign-in form</a>

        <Link to="/" className="auth-page__brand" aria-label="Autara home">
          <h1 className="auth-page__name"><Logo size={36} /></h1>
        </Link>

        <section
          className="auth-card"
          id="auth-card"
          aria-label={isLogin ? 'Log in' : 'Create an account'}
        >
          {state?.accountDeleted && (
            <div className="status-box status-box--ok" role="status" style={{ marginBottom: 16 }}>
              Your account and its data have been deleted.
            </div>
          )}

          <div className="auth-card__intro">
            <h2>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
            <p>{isLogin
              ? 'Log in to continue where you left off.'
              : 'Free to use. Family accounts are created by a parent or legal guardian.'}</p>
          </div>

          <AuthToggle activeTab={activeTab} onChange={setActiveTab} />

          <div
            id={`auth-panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`auth-tab-${activeTab}`}
          >
            {isLogin ? <LoginForm /> : <SignupForm />}
          </div>
        </section>

        <p className="auth-page__footer">
          {isLogin
            ? <>No account yet?{' '}
                <button type="button" className="auth-page__switch-btn" onClick={() => setActiveTab('signup')}>Sign up</button>
              </>
            : <>Already have an account?{' '}
                <button type="button" className="auth-page__switch-btn" onClick={() => setActiveTab('login')}>Log in</button>
              </>
          }
        </p>
      </main>
    </div>
  )
}
