import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createSeedState, LEVELS, loadState, saveState, SESSION_KEY, STORAGE_KEY } from './data.js'
import { isSupabaseConfigured, supabase } from './supabase.js'

const AuthContext = createContext(null)
const DataContext = createContext(null)
const ToastContext = createContext(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AppProviders')
  return context
}

export function useData() {
  const context = useContext(DataContext)
  if (!context) throw new Error('useData must be used inside AppProviders')
  return context
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside AppProviders')
  return context
}

export function navigate(path) {
  const next = `#${path}`
  if (window.location.hash !== next) window.location.hash = next
}

export function useHashPath() {
  const [path, setPath] = useState(() => window.location.hash.replace(/^#/, '') || '/')
  useEffect(() => {
    const onChange = () => setPath(window.location.hash.replace(/^#/, '') || '/')
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return path
}

function readStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && parsed.email) return parsed
  } catch {
    /* ignore corrupt session */
  }
  return null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function AppProviders({ children }) {
  const [coach, setCoach] = useState(readStoredSession)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [state, setState] = useState(loadState)
  const [toasts, setToasts] = useState([])
  const toastId = useRef(0)

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      const user = data.session?.user
      setCoach(user ? { name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Coach', email: user.email || '' } : null)
      setAuthLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      const user = session?.user
      setCoach(user ? { name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Coach', email: user.email || '' } : null)
      setAuthLoading(false)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const notify = useCallback((message, tone = 'info') => {
    const id = ++toastId.current
    setToasts((current) => [...current, { id, message, tone }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id))
    }, 3600)
  }, [])

  const login = useCallback(async (email, password) => {
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!EMAIL_RE.test(cleanEmail)) return 'Enter a valid email address.'
    if (!password || password.length < 4) return 'Password must be at least 4 characters.'

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
      if (error) return error.message || 'Unable to sign in.'
      const user = data.session?.user
      const nextCoach = { name: user?.user_metadata?.full_name || cleanEmail.split('@')[0], email: cleanEmail }
      setCoach(nextCoach)
      return ''
    }

    const nextCoach = {
      name: cleanEmail === 'coach@gambitchessacademy.com' ? 'Coach Karthik' : cleanEmail.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      email: cleanEmail,
    }
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextCoach))
    } catch {
      /* ignore storage errors */
    }
    setCoach(nextCoach)
    return ''
  }, [])

  const logout = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {})
    }
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore storage errors */
    }
    setCoach(null)
    navigate('/login')
  }, [])

  const createClassroom = useCallback((payload) => {
    const selected = new Set(payload.studentIds || [])
    const now = new Date()
    const id = `cls-${now.getTime().toString(36)}`
    const startIso = payload.scheduled && payload.scheduledAt ? new Date(payload.scheduledAt).toISOString() : now.toISOString()
    const sessions = {}
    const attendance = {}
    LEVELS.forEach((level) => {
      sessions[level] = {
        capacity: Math.max(1, Number(payload.capacities?.[level]) || 15),
        durationMin: payload.durationMin || 60,
        studentIds: [],
      }
    })
    ;(state.students || []).forEach((student) => {
      if (!selected.has(student.id)) return
      sessions[student.level].studentIds.push(student.id)
      attendance[student.id] = {
        studentId: student.id,
        level: student.level,
        attended: !payload.scheduled,
        minutes: 0,
        games: 0,
      }
    })
    const classroom = {
      id,
      title: String(payload.title || 'Untitled classroom').trim() || 'Untitled classroom',
      status: payload.scheduled ? 'scheduled' : 'live',
      createdAt: now.toISOString(),
      scheduledAt: startIso,
      durationMin: payload.durationMin || 60,
      visibility: payload.visibility === 'private' ? 'private' : 'public',
      openToAll: Boolean(payload.openToAll),
      notifyByEmail: Boolean(payload.notifyByEmail),
      sessions,
      attendance,
      liveJoined: 0,
      notes: [],
      materials: [],
    }
    setState((current) => ({ ...current, classrooms: [classroom, ...current.classrooms] }))
    return id
  }, [state.students])

  const admitStudent = useCallback((studentId, level) => {
    let result = null
    setState((current) => {
      const liveClassroom = current.classrooms.find((item) => item.status === 'live')
      const waiting = current.waitingRoom.find((item) => item.studentId === studentId)
      const targetLevel = LEVELS.includes(level) ? level : waiting?.preferredLevel || 'Beginner'
      if (!liveClassroom) return current
      const sessions = {
        ...liveClassroom.sessions,
        [targetLevel]: {
          ...liveClassroom.sessions[targetLevel],
          studentIds: liveClassroom.sessions[targetLevel].studentIds.includes(studentId)
            ? liveClassroom.sessions[targetLevel].studentIds
            : [...liveClassroom.sessions[targetLevel].studentIds, studentId],
        },
      }
      const attendance = {
        ...liveClassroom.attendance,
        [studentId]: { studentId, level: targetLevel, attended: true, minutes: 0, games: 0 },
      }
      result = { classroomId: liveClassroom.id, classroomTitle: liveClassroom.title, level: targetLevel }
      return {
        ...current,
        waitingRoom: current.waitingRoom.filter((item) => item.studentId !== studentId),
        classrooms: current.classrooms.map((item) => (item.id === liveClassroom.id ? { ...item, sessions, attendance, liveJoined: (item.liveJoined || 0) + 1 } : item)),
      }
    })
    return result
  }, [])

  const dismissWaiting = useCallback((studentId) => {
    setState((current) => ({ ...current, waitingRoom: current.waitingRoom.filter((item) => item.studentId !== studentId) }))
  }, [])

  const addNote = useCallback((classroomId, text) => {
    const note = { id: `note-${Date.now().toString(36)}`, author: coach?.name || 'Coach', text: String(text || '').trim(), at: new Date().toISOString() }
    if (!note.text) return
    setState((current) => ({
      ...current,
      classrooms: current.classrooms.map((item) => (item.id === classroomId ? { ...item, notes: [...(item.notes || []), note] } : item)),
    }))
  }, [coach])

  const addMaterial = useCallback((classroomId, material) => {
    const next = {
      id: `mat-${Date.now().toString(36)}`,
      kind: material.kind || 'Link',
      title: String(material.title || '').trim(),
      detail: String(material.detail || '').trim(),
    }
    if (!next.title) return
    setState((current) => ({
      ...current,
      classrooms: current.classrooms.map((item) => (item.id === classroomId ? { ...item, materials: [...(item.materials || []), next] } : item)),
    }))
  }, [])

  const updateStudent = useCallback((studentId, patch) => {
    setState((current) => ({
      ...current,
      students: current.students.map((student) => (student.id === studentId && !student.demographicsLocked ? { ...student, ...patch } : student)),
    }))
  }, [])

  const setStudentLock = useCallback((studentId, locked) => {
    setState((current) => ({
      ...current,
      students: current.students.map((student) => (student.id === studentId ? { ...student, demographicsLocked: locked } : student)),
    }))
  }, [])

  const updatePreferences = useCallback((patch) => {
    setState((current) => ({ ...current, preferences: { ...current.preferences, ...patch } }))
  }, [])

  const resetDemo = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
    setState(createSeedState())
  }, [])

  const authValue = useMemo(() => ({ coach, isAuthenticated: Boolean(coach), authLoading, login, logout }), [coach, authLoading, login, logout])
  const dataValue = useMemo(() => ({
    state,
    students: state.students,
    classrooms: state.classrooms,
    waitingRoom: state.waitingRoom,
    preferences: state.preferences,
    createClassroom,
    admitStudent,
    dismissWaiting,
    addNote,
    addMaterial,
    updateStudent,
    setStudentLock,
    updatePreferences,
    resetDemo,
  }), [state, createClassroom, admitStudent, dismissWaiting, addNote, addMaterial, updateStudent, setStudentLock, updatePreferences, resetDemo])

  return (
    <ToastContext.Provider value={notify}>
      <AuthContext.Provider value={authValue}>
        <DataContext.Provider value={dataValue}>
          {children}
          <div className="toast-stack" aria-live="polite">
            {toasts.map((toast) => (
              <div key={toast.id} className={`toast toast-${toast.tone || 'info'}`}>
                {toast.message}
              </div>
            ))}
          </div>
        </DataContext.Provider>
      </AuthContext.Provider>
    </ToastContext.Provider>
  )
}
