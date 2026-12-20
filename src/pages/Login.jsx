import { useState } from 'react'
import { useAuth } from '../lib/store.jsx'
import { isSupabaseConfigured } from '../lib/supabase.js'
import Icon, { KnightLogo } from '../components/Icons.jsx'

const CURRENT_YEAR = new Date().getFullYear()

export default function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState('coach@gambitchessacademy.com')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const message = await login(email, password)
      if (message) setError(message)
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function fillDemo() {
    setEmail('coach@gambitchessacademy.com')
    setPassword('gambit1234')
    setError('')
  }

  return (
    <main className="login-screen">
      <div className="login-checker" aria-hidden="true" />
      <div className="login-glow login-glow-one" aria-hidden="true" />
      <div className="login-glow login-glow-two" aria-hidden="true" />
      <header className="login-brand">
        <KnightLogo size={44} />
        <div>
          <strong>GAMBIT CHESS ACADEMY</strong>
          <span>Coaching Platform</span>
        </div>
      </header>

      <section className="login-hero">
        <p className="eyebrow light">Coach &amp; Academy Portal</p>
        <h1>Develop your next move.</h1>
        <p className="login-sub">
          Run live classrooms for every level, manage your waiting room, and share attendance and game reports with parents.
        </p>
        <ul className="login-points">
          <li><span>4</span> level sessions in every classroom — Beginner to Master</li>
          <li><span>Live</span> chess board + locked Jitsi video for students</li>
          <li><span>Reports</span> hours and games per student, month or date range</li>
        </ul>
      </section>

      <section className="login-card" aria-label="Sign in">
        <div className="login-card-head">
          <h2>Sign in</h2>
          <p>Welcome back, Coach. Enter your academy credentials to continue.</p>
        </div>
        <form onSubmit={handleSubmit} className="login-form">
          <label className="field">
            <span>Email address</span>
            <input
              type="email"
              autoComplete="username"
              placeholder="coach@gambitchessacademy.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div className="demo-hint">
            <Icon name="info" size={16} />
            <div>
              <strong>Demo mode</strong>
              <p>No backend is connected yet. Any valid email with a 4+ character password signs in locally.</p>
              <button type="button" className="text-link" onClick={fillDemo}>Use demo coach credentials</button>
            </div>
          </div>
        )}
      </section>

      <footer className="login-footer">© {CURRENT_YEAR} Gambit Chess Academy · Coaching Platform</footer>
    </main>
  )
}
