import { useState } from 'react'
import { useAuth } from '../lib/store.jsx'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { STORAGE_KEYS } from '../lib/portalStorage.js'
import Icon from '../components/Icons.jsx'
import '../login.css'

function readLastEmail() {
  try {
    return STORAGE_KEYS.lastEmail ? localStorage.getItem(STORAGE_KEYS.lastEmail) || '' : ''
  } catch {
    return ''
  }
}

function formatDob(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8)
  if (digits.length > 4) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
  if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return digits
}

function LoginBackdrop() {
  return (
    <div
      className="auth-backdrop"
      aria-hidden="true"
      style={{ backgroundImage: `url(${import.meta.env.BASE_URL}login-background.webp)` }}
    />
  )
}

// `mode`:
//   'coach'   - the Coach Online Classroom build: only the academy email + password form.
//   'student' - the Student Online Classroom build: only the parent mobile + date of birth form.
export default function Login({ mode }) {
  const { login, loginStudent } = useAuth()
  const supabaseMode = isSupabaseConfigured
  const isStudentMode = mode === 'student'
  const [remember, setRemember] = useState(true)
  const [email, setEmail] = useState(() => (!isStudentMode ? readLastEmail() || (supabaseMode ? '' : 'coach@gambitchessacademy.com') : ''))
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [phone, setPhone] = useState('')
  const [dob, setDob] = useState('')
  const [profiles, setProfiles] = useState([])
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleCoachSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const message = await login(email, password, { remember })
      if (message) {
        setError(message)
      } else if (supabaseMode && STORAGE_KEYS.lastEmail) {
        try {
          localStorage.setItem(STORAGE_KEYS.lastEmail, email.trim().toLowerCase())
        } catch {
          /* ignore storage errors */
        }
      }
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleStudentSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await loginStudent(phone, dob, selectedStudentId)
      if (result?.error) {
        setError(result.error)
      } else if (result?.students) {
        setProfiles(result.students)
        setSelectedStudentId(result.students[0]?.id || '')
      } else {
        setProfiles([])
      }
    } catch (err) {
      setError(err?.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function fillDemoCoach() {
    setEmail('coach@gambitchessacademy.com')
    setPassword('gambit1234')
    setError('')
  }

  return (
    <main className="auth-screen">
      <LoginBackdrop />
      <div className="auth-content">
        <section className="auth-card" aria-labelledby="login-title">
          <div className="auth-card-head">
            <img
              className="auth-card-logo"
              src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
              alt="Gambit Chess Academy"
            />
            <p className="auth-eyebrow">Gambit Chess Academy</p>
            <h1 id="login-title">{isStudentMode ? 'Student Online Classroom' : 'Coach Online Classroom'}</h1>
            <p className="auth-description">
              {isStudentMode
                ? 'Sign in with the registered parent mobile and student date of birth to join the Student Online Classroom.'
                : 'Sign in with your academy coach email and password to open the Coach Online Classroom.'}
            </p>
          </div>

          {isStudentMode ? (
            <form className="auth-form" onSubmit={handleStudentSubmit}>
              <label>
                <span>Registered mobile</span>
                <input
                  autoComplete="tel"
                  inputMode="numeric"
                  maxLength={10}
                  onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
                  pattern="[0-9]{10}"
                  placeholder="10-digit mobile number"
                  required
                  type="tel"
                  value={phone}
                />
              </label>
              <label>
                <span>Student date of birth</span>
                <input
                  autoComplete="bday"
                  inputMode="numeric"
                  maxLength={10}
                  onChange={(event) => setDob(formatDob(event.target.value))}
                  placeholder="DD/MM/YYYY"
                  required
                  type="text"
                  value={dob}
                />
              </label>
              {profiles.length > 0 && (
                <fieldset className="profile-picker">
                  <legend>Select student</legend>
                  {profiles.map((profile) => (
                    <label className="profile-option" key={profile.id}>
                      <input
                        checked={selectedStudentId === profile.id}
                        name="student-profile"
                        onChange={() => setSelectedStudentId(profile.id)}
                        type="radio"
                        value={profile.id}
                      />
                      <span>{`${profile.f_name || ''} ${profile.l_name || ''}`.trim()}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <div className="auth-actions">
                <button className="auth-submit" disabled={submitting} type="submit">
                  {submitting ? 'Verifying…' : profiles.length > 0 ? 'Enter portal' : 'Verify & sign in'}
                </button>
              </div>
              <p className="auth-session-note">
                <Icon name="shield" size={14} />
                <span>For your safety this portal signs you out when you close the tab, or after 30 minutes of inactivity.</span>
              </p>
            </form>
          ) : (
            <form className="auth-form" onSubmit={handleCoachSubmit}>
              <label>
                <span>Email</span>
                <input
                  autoComplete="username"
                  placeholder={supabaseMode ? 'Your staff account email' : 'Your coach email'}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type={supabaseMode ? 'email' : 'text'}
                />
              </label>
              <label>
                <span>Password</span>
                <div className="auth-password-wrap">
                  <input
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                  </button>
                </div>
              </label>
              <label className="auth-remember">
                <input
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  type="checkbox"
                />
                <span>
                  <strong>Remember this device</strong>
                  <small>Off = signed out when the browser closes. Leave it off on shared computers.</small>
                </span>
              </label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <div className="auth-actions">
                <button className="auth-submit" disabled={submitting} type="submit">
                  {submitting ? 'Signing in…' : 'Sign in'}
                </button>
              </div>
              {supabaseMode && (
                <p className="auth-session-note">
                  <Icon name="shield" size={14} />
                  <span>Coaches only. Student accounts cannot sign in here — students use the Student Online Classroom.</span>
                </p>
              )}
            </form>
          )}

          {!supabaseMode && !isStudentMode && (
            <div className="auth-demo-hint">
              <Icon name="info" size={16} />
              <div>
                <strong>Demo mode · coach sign-in</strong>
                <p>Coach: any valid email + 4+ character password.</p>
                <span className="demo-links">
                  <button type="button" className="text-link" onClick={fillDemoCoach}>Use demo coach credentials</button>
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
