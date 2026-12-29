import { createClient } from '@supabase/supabase-js'
import { IS_STUDENT_BUILD, STORAGE_KEYS, migrateLegacyStorage } from './portalStorage.js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// Runs before the client reads its stored session so an existing coach/student
// login from the previous single-portal build is carried over automatically.
migrateLegacyStorage()

function remembersCoachDevice() {
  if (IS_STUDENT_BUILD || !STORAGE_KEYS.remember) return false
  try {
    return localStorage.getItem(STORAGE_KEYS.remember) !== '0'
  } catch {
    return true
  }
}

// Auth tokens are namespaced per portal. Student tokens only ever live in
// sessionStorage (closing the tab/browser signs the student out). Coach tokens
// persist in localStorage only when "Remember this device" is on; otherwise
// they live in sessionStorage too.
const modeAuthStorage = {
  getItem() {
    try {
      if (IS_STUDENT_BUILD || !remembersCoachDevice()) return sessionStorage.getItem(STORAGE_KEYS.auth)
      return localStorage.getItem(STORAGE_KEYS.auth)
    } catch {
      return null
    }
  },
  setItem(_key, value) {
    try {
      if (IS_STUDENT_BUILD || !remembersCoachDevice()) {
        sessionStorage.setItem(STORAGE_KEYS.auth, value)
        localStorage.removeItem(STORAGE_KEYS.auth)
      } else {
        localStorage.setItem(STORAGE_KEYS.auth, value)
        sessionStorage.removeItem(STORAGE_KEYS.auth)
      }
    } catch {
      /* storage unavailable */
    }
  },
  removeItem() {
    try {
      localStorage.removeItem(STORAGE_KEYS.auth)
      sessionStorage.removeItem(STORAGE_KEYS.auth)
    } catch {
      /* ignore */
    }
  },
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: false,
        persistSession: true,
        storageKey: STORAGE_KEYS.auth,
        storage: modeAuthStorage,
      },
    })
  : null

// Coach sign-in: choose localStorage ("remember this device") or sessionStorage
// before Supabase writes the token. Students are always session-only.
export function prepareAuthStorage(remember) {
  try {
    if (!IS_STUDENT_BUILD && STORAGE_KEYS.remember) {
      localStorage.setItem(STORAGE_KEYS.remember, remember ? '1' : '0')
    }
    if (IS_STUDENT_BUILD) return
    if (remember) sessionStorage.removeItem(STORAGE_KEYS.auth)
    else localStorage.removeItem(STORAGE_KEYS.auth)
  } catch {
    /* ignore storage errors */
  }
}

// Server-side role check (the same SQL function used by the staff RLS policies).
// Students get `false`; only academy staff get `true`. Never infer "coach" from
// the absence of student metadata.
export async function checkStaffAccess() {
  if (!isSupabaseConfigured || !supabase) return { allowed: false }
  try {
    const { data, error } = await supabase.rpc('portal_is_staff')
    if (error) return { allowed: false, error: error.message || 'Unable to verify coach access.' }
    return { allowed: data === true }
  } catch (err) {
    return { allowed: false, error: err?.message || 'Unable to verify coach access.' }
  }
}
