import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createSeedState, INITIAL_STUDENT_PASSWORD, LEVELS, loadState, saveState, SESSION_KEY, STORAGE_KEY } from './data.js'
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
    if (parsed && (parsed.role === 'student' || parsed.role === 'coach') && parsed.name) return parsed
  } catch {
    /* ignore corrupt session */
  }
  return null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function titleCaseEmail(email) {
  return email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase())
}

export function AppProviders({ children }) {
  const [session, setSession] = useState(readStoredSession)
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
    const applySupabaseSession = (supabaseSession) => {
      const user = supabaseSession?.user
      setSession(user ? { role: 'coach', name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Coach', email: user.email || '' } : null)
    }
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      applySupabaseSession(data.session)
      setAuthLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, supabaseSession) => {
      if (!active) return
      applySupabaseSession(supabaseSession)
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

  const login = useCallback(async (identifier, password) => {
    const rawIdentifier = String(identifier || '').trim()
    const cleanIdentifier = rawIdentifier.toLowerCase()
    if (!rawIdentifier) return 'Enter your email or student username.'
    if (!password || password.length < 4) return 'Password must be at least 4 characters.'

    if (isSupabaseConfigured && supabase) {
      if (!EMAIL_RE.test(cleanIdentifier)) return 'Enter the email address linked to your account.'
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanIdentifier, password })
      if (error) return error.message || 'Unable to sign in.'
      const user = data.session?.user
      setSession({ role: 'coach', name: user?.user_metadata?.full_name || titleCaseEmail(cleanIdentifier), email: cleanIdentifier })
      return ''
    }

    const matchedStudent = state.students.find(
      (student) => student.username?.toLowerCase() === cleanIdentifier || student.email?.toLowerCase() === cleanIdentifier,
    )
    if (matchedStudent) {
      if (password !== (matchedStudent.password || INITIAL_STUDENT_PASSWORD)) {
        return 'Incorrect password for this student account.'
      }
      const nextSession = {
        role: 'student',
        name: `${matchedStudent.firstName} ${matchedStudent.lastName}`,
        email: matchedStudent.email,
        studentId: matchedStudent.id,
      }
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession))
      } catch {
        /* ignore storage errors */
      }
      setSession(nextSession)
      return ''
    }

    if (!EMAIL_RE.test(cleanIdentifier)) {
      return 'Enter a valid coach email, or a student username such as gambit_1.'
    }

    const nextCoach = {
      role: 'coach',
      name: cleanIdentifier === 'coach@gambitchessacademy.com' ? 'Coach Karthik' : titleCaseEmail(cleanIdentifier),
      email: cleanIdentifier,
    }
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextCoach))
    } catch {
      /* ignore storage errors */
    }
    setSession(nextCoach)
    return ''
  }, [state.students])

  const logout = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {})
    }
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore storage errors */
    }
    setSession(null)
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
    const note = { id: `note-${Date.now().toString(36)}`, author: session?.name || 'Coach', text: String(text || '').trim(), at: new Date().toISOString() }
    if (!note.text) return
    setState((current) => ({
      ...current,
      classrooms: current.classrooms.map((item) => (item.id === classroomId ? { ...item, notes: [...(item.notes || []), note] } : item)),
    }))
  }, [session])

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

  const coach = session?.role === 'coach' ? session : null
  const student = session?.role === 'student'
    ? state.students.find((item) => item.id === session.studentId) || null
    : null
  const role = session?.role || null

  const authValue = useMemo(() => ({
    session,
    role,
    coach,
    student,
    isAuthenticated: Boolean(session && (role === 'coach' || student)),
    authLoading,
    login,
    logout,
  }), [session, role, coach, student, authLoading, login, logout])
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
