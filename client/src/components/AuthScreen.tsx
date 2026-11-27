import { useState, type FormEvent } from 'react'
import { ArrowRight, BarChart3, LockKeyhole, WalletCards } from 'lucide-react'
import { apiRequest } from '../api'
import type { AuthSession } from '../types'

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void
}

export default function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [registering, setRegistering] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const session = await apiRequest<AuthSession>(
        registering ? '/auth/register' : '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(
            registering ? { name: name.trim(), email: email.trim(), password } : { email: email.trim(), password },
          ),
        },
      )
      onAuthenticated(session)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to sign in')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="brand-lockup brand-lockup-light">
          <span className="brand-symbol"><WalletCards size={21} /></span>
          <span>Finova</span>
        </div>
        <div className="auth-story-copy">
          <span className="eyebrow eyebrow-light"><BarChart3 size={15} /> PERSONAL FINANCE, MADE CLEAR</span>
          <h1>Make room for<br />what matters.</h1>
          <p>One calm place to understand your spending, plan ahead, and feel good about your money.</p>
        </div>
        <div className="auth-story-footer">
          <span className="story-dot" />
          Your financial picture, all in one place
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-brand brand-lockup">
          <span className="brand-symbol"><WalletCards size={21} /></span>
          <span>Finova</span>
        </div>
        <div className="auth-form-wrap">
          <div className="auth-heading">
            <span className="eyebrow">{registering ? 'GET STARTED' : 'WELCOME BACK'}</span>
            <h2>{registering ? 'Create your account' : 'Sign in to Finova'}</h2>
            <p>{registering ? 'A clearer view of your finances starts here.' : 'Your money dashboard is ready when you are.'}</p>
          </div>

          <form className="auth-form" onSubmit={submit}>
            {registering && (
              <label className="field">
                <span>Your name</span>
                <input
                  autoComplete="name"
                  maxLength={100}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Alex Morgan"
                  required
                  value={name}
                />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                autoComplete={registering ? 'new-password' : 'current-password'}
                minLength={registering ? 8 : undefined}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={registering ? 'At least 8 characters' : 'Enter your password'}
                required
                type="password"
                value={password}
              />
            </label>

            {error && <div className="form-error" role="alert">{error}</div>}

            <button className="button button-primary auth-submit" disabled={submitting} type="submit">
              {submitting ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-switch">
            {registering ? 'Already have an account?' : 'New to Finova?'}
            <button type="button" onClick={() => { setRegistering(!registering); setError('') }}>
              {registering ? 'Sign in' : 'Create an account'}
            </button>
          </p>
          <div className="secure-note"><LockKeyhole size={14} /> Your data is private and protected</div>
        </div>
      </section>
    </main>
  )
}
