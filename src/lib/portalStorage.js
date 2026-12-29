import { PORTAL_MODE } from './portalMode.js'

export const IS_COACH_BUILD = PORTAL_MODE === 'coach'
export const IS_STUDENT_BUILD = PORTAL_MODE === 'student'

// The Coach build never accepts a student login and vice versa.
export const ALLOW_COACH = IS_COACH_BUILD
export const ALLOW_STUDENT = IS_STUDENT_BUILD

// Keys used by the old single-portal build. The coach build migrates them once.
export const LEGACY_KEYS = {
  auth: 'gambit_coaching_auth',
  liveState: 'gambit_coaching_platform_live_v1',
  demoState: 'gambit_coaching_platform_v2',
  demoSession: 'gambit_coaching_session',
}

// Every browser key is namespaced per portal so the coach and student builds,
// even when served from the same origin (GitHub Pages sub-paths), never share
// a session, classroom state or "remember me" flag.
export const STORAGE_KEYS = IS_STUDENT_BUILD
  ? {
      auth: 'gambit_student_auth_v1',
      liveState: 'gambit_student_live_state_v1',
      demoState: 'gambit_student_demo_state_v1',
      demoSession: 'gambit_student_session_v1',
      remember: null,
      lastEmail: null,
    }
  : {
      auth: 'gambit_coach_auth_v1',
      liveState: 'gambit_coach_live_state_v1',
      demoState: 'gambit_coach_demo_state_v1',
      demoSession: 'gambit_coach_session_v1',
      remember: 'gambit_coach_remember_v1',
      lastEmail: 'gambit_coach_last_email',
    }

// Students are signed out after this much inactivity (their tokens also live in
// sessionStorage, so closing the tab/browser ends the session immediately).
export const STUDENT_IDLE_TIMEOUT_MS = 30 * 60 * 1000

function hasStorage() {
  return typeof window !== 'undefined' && typeof localStorage !== 'undefined' && typeof sessionStorage !== 'undefined'
}

function decodeJwtPayload(token) {
  try {
    const segment = String(token || '').split('.')[1]
    if (!segment) return null
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

function authBlobBelongsToPortal(value, studentPortal) {
  let parsed = null
  try {
    parsed = JSON.parse(value)
  } catch {
    return false
  }
  if (!parsed?.access_token) return false
  const claims = decodeJwtPayload(parsed.access_token)
  const studentToken = Boolean(claims?.user_metadata?.student_id)
  return studentPortal ? studentToken : !studentToken
}

// One-time move of the previous single-portal keys into the namespaced keys of
// the coach / student build. A token is only migrated into the portal it belongs to.
export function migrateLegacyStorage() {
  if (!hasStorage()) return
  try {
    const newAuth = STORAGE_KEYS.auth
    const alreadyStored = IS_STUDENT_BUILD ? sessionStorage.getItem(newAuth) : localStorage.getItem(newAuth)
    const legacyAuth = localStorage.getItem(LEGACY_KEYS.auth)
    if (!alreadyStored && legacyAuth && authBlobBelongsToPortal(legacyAuth, IS_STUDENT_BUILD)) {
      if (IS_STUDENT_BUILD) sessionStorage.setItem(newAuth, legacyAuth)
      else localStorage.setItem(newAuth, legacyAuth)
      localStorage.removeItem(LEGACY_KEYS.auth)
    }

    // Classroom state is owned by the coach browser.
    if (IS_COACH_BUILD) {
      ;[
        [LEGACY_KEYS.liveState, STORAGE_KEYS.liveState],
        [LEGACY_KEYS.demoState, STORAGE_KEYS.demoState],
        [LEGACY_KEYS.demoSession, STORAGE_KEYS.demoSession],
      ].forEach(([from, to]) => {
        const value = localStorage.getItem(from)
        if (!localStorage.getItem(to) && value) {
          localStorage.setItem(to, value)
          localStorage.removeItem(from)
        }
      })
    }
  } catch {
    /* storage unavailable — start with fresh storage */
  }
}
