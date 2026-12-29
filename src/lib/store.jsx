import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  createLiveState,
  createSeedState,
  INITIAL_STUDENT_PASSWORD,
  LEVELS,
  LIVE_STORAGE_KEY,
  loadState,
  mapLiveStudent,
  normalizeLevel,
  saveState,
  SESSION_KEY,
  STORAGE_KEY,
} from './data.js'
import { createLiveSession } from './liveSession.js'
import { ALLOW_COACH, ALLOW_STUDENT, STUDENT_IDLE_TIMEOUT_MS } from './portalStorage.js'
import { checkStaffAccess, isSupabaseConfigured, prepareAuthStorage, supabase } from './supabase.js'

// Payload the coach broadcast to the academy lobby so student devices (which
// have their own browser storage) can discover and join the live classroom.
function liveClassroomSnapshots(classrooms) {
  return (classrooms || [])
    .filter((classroom) => classroom && classroom.status === 'live')
    .map((classroom) => ({
      id: classroom.id,
      title: classroom.title,
      status: classroom.status,
      visibility: classroom.visibility,
      openToAll: Boolean(classroom.openToAll),
      durationMin: classroom.durationMin,
      createdAt: classroom.createdAt,
      scheduledAt: classroom.scheduledAt,
      sessions: classroom.sessions || {},
      attendance: classroom.attendance || {},
    }))
}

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
    if (parsed && parsed.name && ((parsed.role === 'coach' && ALLOW_COACH) || (parsed.role === 'student' && ALLOW_STUDENT))) {
      return parsed
    }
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
  const liveMode = isSupabaseConfigured
  const storageKey = liveMode ? LIVE_STORAGE_KEY : STORAGE_KEY
  const [session, setSession] = useState(readStoredSession)
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured)
  const [state, setState] = useState(() => (liveMode ? loadState(LIVE_STORAGE_KEY, createLiveState) : loadState()))
  const [liveStudents, setLiveStudents] = useState({ loading: liveMode, error: '', loadedAt: null })
  const [toasts, setToasts] = useState([])
  const toastId = useRef(0)
  const stateRef = useRef(state)
  stateRef.current = state
  const sessionRef = useRef(session)
  sessionRef.current = session
  const [lobbyClassroomsByOwner, setLobbyClassroomsByOwner] = useState({})
  const [joinRequests, setJoinRequests] = useState({})
  const [endedClassrooms, setEndedClassrooms] = useState({})
  const lobbyRef = useRef(null)
  const lobbyClientIdRef = useRef(`lobby-${Math.random().toString(36).slice(2, 10)}`)
  const lobbyHandlerRef = useRef(null)
  const seenLiveIdsRef = useRef(new Set())
  const admittedNotifiedRef = useRef(new Set())
  const studentActivityRef = useRef(Date.now())

  useEffect(() => {
    saveState(state, storageKey)
  }, [state, storageKey])

  // Live student roster: read directly from the shared Supabase `students`
  // table (staff RLS). No demo/fake student names are shown in live mode.
  const refreshLiveStudents = useCallback(async () => {
    if (!liveMode || !supabase) return { count: 0 }
    setLiveStudents((current) => ({ ...current, loading: true, error: '' }))
    try {
      const { data, error } = await supabase.from('students').select('*').order('f_name', { ascending: true })
      if (error) throw error
      const mapped = (Array.isArray(data) ? data : []).map(mapLiveStudent)
      setState((current) => ({ ...current, students: mapped }))
      setLiveStudents({ loading: false, error: '', loadedAt: Date.now() })
      return { count: mapped.length }
    } catch (err) {
      const message = err?.message || 'Unable to load students from Supabase.'
      setLiveStudents({ loading: false, error: message, loadedAt: Date.now() })
      return { error: message }
    }
  }, [liveMode])

  // Supabase sessions are either a staff (coach) account or a student account
  // created by the shared `verify-student` Edge Function (user_metadata.student_id).
  // Each portal build only accepts its own role: the Coach build asks Supabase
  // (portal_is_staff) whether the account is staff instead of trusting the
  // absence of student metadata, and the Student build never accepts staff tokens.
  const resolveSupabaseSession = useCallback(async (supabaseSession) => {
    const user = supabaseSession?.user
    if (!user) {
      setSession(null)
      setLiveStudents({ loading: false, error: '', loadedAt: null })
      return
    }
    const studentId = user.user_metadata?.student_id
    if (ALLOW_STUDENT && studentId) {
      let profile = { id: String(studentId), firstName: '', lastName: '', level: LEVELS[0] }
      try {
        const { data } = await supabase.from('students').select('id, f_name, l_name, skills').eq('id', studentId).maybeSingle()
        if (data) {
          profile = {
            id: String(data.id),
            firstName: data.f_name || '',
            lastName: data.l_name || '',
            level: normalizeLevel(String(data.skills || '').trim()),
          }
        }
      } catch {
        /* profile falls back to the id from auth metadata */
      }
      setSession({
        role: 'student',
        name: `${profile.firstName} ${profile.lastName}`.trim() || 'Student',
        email: user.email || '',
        studentId: profile.id,
        profile,
        source: 'supabase',
      })
      return
    }
    if (ALLOW_COACH && !studentId) {
      const access = await checkStaffAccess()
      if (access.allowed) {
        setSession({
          role: 'coach',
          name: user.user_metadata?.full_name || titleCaseEmail(user.email || 'coach@gambitchessacademy.com'),
          email: user.email || '',
          source: 'supabase',
        })
        // Coach is signed in: pull the real student roster from Supabase.
        void refreshLiveStudents()
        return
      }
    }
    // This account is not allowed on this portal (wrong role, or staff check failed) — drop the session.
    await supabase.auth.signOut().catch(() => {})
    setSession(null)
    setLiveStudents({ loading: false, error: '', loadedAt: null })
  }, [refreshLiveStudents])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined
    let active = true
    const applySupabaseSession = (supabaseSession) => {
      resolveSupabaseSession(supabaseSession)
        .catch(() => {
          if (active) setSession(null)
        })
        .finally(() => {
          if (active) setAuthLoading(false)
        })
    }
    supabase.auth.getSession().then(({ data }) => {
      if (active) applySupabaseSession(data.session)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, supabaseSession) => {
      if (!active) return
      // Defer Supabase queries triggered by auth callbacks to avoid a deadlock.
      window.setTimeout(() => {
        if (active) applySupabaseSession(supabaseSession)
      }, 0)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [resolveSupabaseSession])

  const notify = useCallback((message, tone = 'info') => {
    const id = ++toastId.current
    setToasts((current) => [...current, { id, message, tone }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id))
    }, 3600)
  }, [])

  const login = useCallback(async (identifier, password, options = {}) => {
    if (!ALLOW_COACH) return 'Coach sign-in is not available in the Student Online Classroom.'
    const rawIdentifier = String(identifier || '').trim()
    const cleanIdentifier = rawIdentifier.toLowerCase()
    if (!rawIdentifier) return ALLOW_STUDENT ? 'Enter your email or student username.' : 'Enter your coach email address.'
    if (!password || password.length < 4) return 'Password must be at least 4 characters.'

    if (isSupabaseConfigured && supabase) {
      if (!EMAIL_RE.test(cleanIdentifier)) return 'Enter the email address linked to your coach account.'
      // "Remember this device" decides whether the token is kept in localStorage or sessionStorage.
      prepareAuthStorage(options.remember !== false)
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanIdentifier, password })
      if (error) return error.message || 'Unable to sign in.'
      // The Coach Online Classroom only accepts academy staff (verified by Supabase, not by the browser).
      const access = await checkStaffAccess()
      if (!access.allowed) {
        await supabase.auth.signOut().catch(() => {})
        if (access.error) return 'Could not verify coach access right now. Please try again.'
        return 'This account is not a coach account. Students should sign in from the Student Online Classroom.'
      }
      const user = data.session?.user
      setSession({ role: 'coach', name: user?.user_metadata?.full_name || titleCaseEmail(cleanIdentifier), email: cleanIdentifier })
      return ''
    }

    if (ALLOW_STUDENT) {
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
    }

    if (!EMAIL_RE.test(cleanIdentifier)) {
      return ALLOW_STUDENT ? 'Enter a valid coach email, or a student username such as gambit_1.' : 'Enter a valid coach email address.'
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

  // Student sign-in for Supabase mode: the shared `verify-student` Edge Function
  // checks the registered parent/emergency phone + DOB and returns a real
  // Supabase session for that student.
  const loginStudent = useCallback(async (phoneInput, dobInput, studentId) => {
    if (!ALLOW_STUDENT) return { error: 'Student sign-in is not available in the Coach Online Classroom.' }
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Student sign-in by mobile and date of birth is available when Supabase is connected.' }
    }
    const phone = String(phoneInput || '').replace(/\D/g, '').slice(-10)
    const dob = String(dobInput || '').trim()
    if (phone.length !== 10) return { error: 'Enter the 10-digit registered parent mobile number.' }
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(dob)) return { error: 'Enter the student date of birth as DD/MM/YYYY.' }
    try {
      const { data, error } = await supabase.functions.invoke('verify-student', {
        body: { dob, phone, studentId: studentId || undefined },
      })
      if (error?.name === 'FunctionsHttpError' && error.context instanceof Response) {
        let responseError = null
        try {
          responseError = await error.context.clone().json()
        } catch {
          /* fall through to the generic message */
        }
        if (typeof responseError?.error === 'string') return { error: responseError.error }
        return { error: `Student sign-in failed with status ${error.context.status}.` }
      }
      if (error) {
        const message = error?.name === 'FunctionsFetchError'
          ? 'Student sign-in service is unreachable. Please try again in a moment.'
          : error.message || 'Unable to verify student credentials.'
        return { error: message }
      }
      if (data?.requiresStudentSelection) {
        return { students: Array.isArray(data.students) ? data.students : [] }
      }
      if (!data?.session?.access_token || !data?.session?.refresh_token || !data?.student?.id) {
        return { error: 'The verification service returned an invalid session.' }
      }
      // Student sessions are never "remembered": the token only lives in this tab (sessionStorage).
      prepareAuthStorage(false)
      const { error: sessionError } = await supabase.auth.setSession(data.session)
      if (sessionError) return { error: sessionError.message || 'Unable to start the student session.' }
      let level = LEVELS[0]
      try {
        const { data: row } = await supabase.from('students').select('skills').eq('id', data.student.id).maybeSingle()
        if (row) level = normalizeLevel(String(row.skills || '').trim())
      } catch {
        /* level defaults to Classroom-1 */
      }
      const profile = {
        id: String(data.student.id),
        firstName: data.student.f_name || '',
        lastName: data.student.l_name || '',
        level,
      }
      setSession({
        role: 'student',
        name: `${profile.firstName} ${profile.lastName}`.trim() || 'Student',
        email: '',
        studentId: profile.id,
        profile,
        source: 'supabase',
      })
      return {}
    } catch (err) {
      return { error: err?.message || 'Unable to verify student credentials.' }
    }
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
    setSession(null)
    navigate('/login')
  }, [])

  const createClassroom = useCallback((payload) => {
    const selected = new Set(payload.studentIds || [])
    const assignments = payload.assignments || {}
    const requestedLevels = (Array.isArray(payload.levels) ? payload.levels : []).filter((level) => LEVELS.includes(level))
    const chosenLevels = requestedLevels.length ? requestedLevels : LEVELS
    const now = new Date()
    const id = `cls-${now.getTime().toString(36)}`
    const startIso = payload.scheduled && payload.scheduledAt ? new Date(payload.scheduledAt).toISOString() : now.toISOString()
    const sessions = {}
    const attendance = {}
    chosenLevels.forEach((level) => {
      sessions[level] = {
        capacity: Math.max(1, Number(payload.capacities?.[level]) || 15),
        durationMin: payload.durationMin || 60,
        studentIds: [],
      }
    })
    ;(state.students || []).forEach((student) => {
      if (!selected.has(student.id)) return
      const assignedLevel = assignments[student.id]
      if (!LEVELS.includes(assignedLevel) || !sessions[assignedLevel]) return
      sessions[assignedLevel].studentIds.push(student.id)
      attendance[student.id] = {
        studentId: student.id,
        level: assignedLevel,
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
      visibility: payload.visibility === 'public' ? 'public' : 'private',
      openToAll: Boolean(payload.openToAll),
      notifyByEmail: Boolean(payload.notifyByEmail),
      sessions,
      attendance,
      liveJoined: 0,
      notes: [],
      materials: [],
    }
    const nextState = { ...stateRef.current, classrooms: [classroom, ...stateRef.current.classrooms] }
    stateRef.current = nextState
    setState(nextState)
    return id
  }, [state.students])

  // Coach → student device: announce the live classroom over the shared lobby channel.
  const broadcastClassrooms = useCallback((classrooms) => {
    if (!liveMode || sessionRef.current?.role !== 'coach' || !lobbyRef.current) return
    lobbyRef.current.send('lobby:classrooms', {
      owner: sessionRef.current?.email || 'coach',
      classrooms: liveClassroomSnapshots(classrooms),
    })
  }, [liveMode])

  const admitStudent = useCallback((studentId, level) => {
    const current = stateRef.current
    const liveClassroom = current.classrooms.find((item) => item.status === 'live')
    if (!liveClassroom) return null
    const availableLevels = LEVELS.filter((lvl) => liveClassroom.sessions?.[lvl])
    if (!availableLevels.length) return null
    const waiting = current.waitingRoom.find((item) => item.studentId === studentId)
    const targetLevel = [level, waiting?.preferredLevel].find((lvl) => LEVELS.includes(lvl) && liveClassroom.sessions?.[lvl]) || availableLevels[0]
    const sessionData = liveClassroom.sessions[targetLevel]
    const sessions = {
      ...liveClassroom.sessions,
      [targetLevel]: {
        ...sessionData,
        studentIds: sessionData.studentIds.includes(studentId) ? sessionData.studentIds : [...sessionData.studentIds, studentId],
      },
    }
    const attendance = {
      ...liveClassroom.attendance,
      [studentId]: { studentId, level: targetLevel, attended: true, minutes: 0, games: 0 },
    }
    const nextClassroom = { ...liveClassroom, sessions, attendance, liveJoined: (liveClassroom.liveJoined || 0) + 1 }
    const nextState = {
      ...current,
      waitingRoom: current.waitingRoom.filter((item) => item.studentId !== studentId),
      classrooms: current.classrooms.map((item) => (item.id === liveClassroom.id ? nextClassroom : item)),
    }
    stateRef.current = nextState
    setState(nextState)
    const result = { classroomId: liveClassroom.id, classroomTitle: liveClassroom.title, level: targetLevel }
    if (liveMode) {
      broadcastClassrooms(nextState.classrooms)
      lobbyRef.current?.send('lobby:admit', { ...result, studentId })
    }
    return result
  }, [liveMode, broadcastClassrooms])

  // Move a student to a different classroom group inside an existing classroom.
  const reassignStudent = useCallback((classroomId, studentId, nextLevel) => {
    if (!LEVELS.includes(nextLevel)) return false
    const current = stateRef.current
    const target = current.classrooms.find((item) => item.id === classroomId)
    if (!target || !target.sessions?.[nextLevel]) return false
    const row = target.attendance?.[studentId]
    if (!row) return false
    if (row.level === nextLevel) return true
    const sessions = {}
    Object.entries(target.sessions).forEach(([lvl, sess]) => {
      sessions[lvl] = { ...sess, studentIds: (sess.studentIds || []).filter((id) => id !== studentId) }
    })
    sessions[nextLevel] = { ...sessions[nextLevel], studentIds: [...(sessions[nextLevel].studentIds || []), studentId] }
    const attendance = { ...target.attendance, [studentId]: { ...row, level: nextLevel } }
    const nextState = {
      ...current,
      classrooms: current.classrooms.map((item) => (item.id === classroomId ? { ...item, sessions, attendance } : item)),
    }
    stateRef.current = nextState
    setState(nextState)
    return true
  }, [])

  // Coach switches the live room to a classroom group that was not opened at creation time.
  const ensureClassroomSession = useCallback((classroomId, level) => {
    if (sessionRef.current?.role !== 'coach' || !LEVELS.includes(level)) return false
    const current = stateRef.current
    const target = current.classrooms.find((item) => item.id === classroomId)
    if (!target) return false
    if (target.sessions?.[level]) return true
    const sessions = {
      ...(target.sessions || {}),
      [level]: { capacity: 15, durationMin: target.durationMin || 60, studentIds: [] },
    }
    const nextState = {
      ...current,
      classrooms: current.classrooms.map((item) => (item.id === classroomId ? { ...item, sessions } : item)),
    }
    stateRef.current = nextState
    setState(nextState)
    return true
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

  const endClassroom = useCallback((classroomId) => {
    setState((current) => ({
      ...current,
      classrooms: current.classrooms.map((item) => (item.id === classroomId ? { ...item, status: 'completed', endedAt: new Date().toISOString() } : item)),
    }))
  }, [])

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

  const refreshStudents = useCallback(async () => {
    if (liveMode) return refreshLiveStudents()
    return { count: 0 }
  }, [liveMode, refreshLiveStudents])

  const coach = session?.role === 'coach' ? session : null
  const student = useMemo(() => {
    if (session?.role !== 'student') return null
    if (session.profile) return { ...session.profile, username: session.email || '', source: 'supabase' }
    return state.students.find((item) => item.id === session.studentId) || null
  }, [session, state.students])
  const role = session?.role || null

  // ---- Student session expiry -----------------------------------------------------------------
  // Student tokens live in sessionStorage (gone when the tab closes). On top of that, a student
  // is signed out automatically after STUDENT_IDLE_TIMEOUT_MS without any interaction.
  useEffect(() => {
    if (!ALLOW_STUDENT || role !== 'student' || !session) return undefined
    studentActivityRef.current = Date.now()
    const touch = () => {
      studentActivityRef.current = Date.now()
    }
    const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'scroll', 'focus', 'visibilitychange']
    activityEvents.forEach((name) => window.addEventListener(name, touch, { passive: true }))
    const timer = window.setInterval(() => {
      if (Date.now() - studentActivityRef.current < STUDENT_IDLE_TIMEOUT_MS) return
      notify('Your student session expired after 30 minutes of inactivity. Please sign in again.', 'info')
      void logout()
    }, 30000)
    return () => {
      activityEvents.forEach((name) => window.removeEventListener(name, touch))
      window.clearInterval(timer)
    }
  }, [role, session, logout, notify])

  // ---- Academy lobby (cross-device realtime over Supabase Broadcast) -------------------------
  // Coach announces live classrooms; students announce themselves and ask to join; coach admits.
  lobbyHandlerRef.current = (message) => {
    const payload = message?.payload || {}
    if (message?.role === 'coach' && role === 'student' && student) {
      if (message.type === 'lobby:classrooms') {
        const list = Array.isArray(payload.classrooms) ? payload.classrooms : []
        const owner = payload.owner || 'coach'
        setLobbyClassroomsByOwner((prev) => ({ ...prev, [owner]: list }))
        list.forEach((classroom) => {
          if (!classroom?.id || seenLiveIdsRef.current.has(classroom.id)) return
          seenLiveIdsRef.current.add(classroom.id)
          if (classroom.attendance?.[student.id]) {
            notify(`Live class started: “${classroom.title}”. Opening the live classroom…`, 'success')
            window.setTimeout(() => navigate(`/classrooms/${classroom.id}/live`), 1200)
          } else {
            notify(
              `Live class started: “${classroom.title}”. ${classroom.openToAll ? 'Joining the waiting room…' : 'Ask your coach to admit you.'}`,
              'info',
            )
          }
        })
        return
      }
      if (message.type === 'lobby:admit') {
        if (String(payload.studentId) !== String(student.id)) return
        const key = `${payload.classroomId}:${payload.level}`
        if (admittedNotifiedRef.current.has(key)) return
        admittedNotifiedRef.current.add(key)
        notify(`You have been admitted to “${payload.classroomTitle}” · ${payload.level}. Joining now…`, 'success')
        window.setTimeout(() => navigate(`/classrooms/${payload.classroomId}/live`), 600)
        return
      }
      if (message.type === 'lobby:ended') {
        const endedId = payload.classroomId
        if (!endedId) return
        setEndedClassrooms((prev) => (prev[endedId] ? prev : {
          ...prev,
          [endedId]: { reason: payload.reason === 'exit' ? 'exit' : 'ended', message: payload.message || 'Class ended by your coach. Thank you for attending!', at: Date.now() },
        }))
        setLobbyClassroomsByOwner((prev) => {
          const next = {}
          Object.entries(prev).forEach(([owner, list]) => {
            next[owner] = (list || []).filter((classroom) => classroom.id !== endedId)
          })
          return next
        })
      }
      return
    }

    if (message?.role === 'student' && role === 'coach') {
      if (message.type === 'lobby:hello') {
        broadcastClassrooms(stateRef.current.classrooms)
        return
      }
      if (message.type === 'lobby:join') {
        const studentId = String(payload.studentId || '')
        if (!studentId) return
        const current = stateRef.current
        const liveClassroom = current.classrooms.find((item) => item.status === 'live')
        if (!liveClassroom) return
        if (current.waitingRoom.some((item) => item.studentId === studentId)) {
          broadcastClassrooms(current.classrooms)
          return
        }
        const roster = current.students.find((item) => item.id === studentId)
        const entry = {
          studentId,
          name: payload.name || (roster ? `${roster.firstName} ${roster.lastName}`.trim() : studentId),
          since: new Date().toISOString(),
          preferredLevel: LEVELS.includes(payload.preferredLevel) ? payload.preferredLevel : roster?.level || LEVELS[0],
          classroomId: payload.classroomId || liveClassroom.id,
        }
        const nextState = { ...current, waitingRoom: [...current.waitingRoom, entry] }
        stateRef.current = nextState
        setState(nextState)
        notify(`${entry.name} is waiting in the lobby for “${liveClassroom.title}”.`, 'info')
        broadcastClassrooms(nextState.classrooms)
      }
    }
  }

  useEffect(() => {
    if (!liveMode || !role || !session) return undefined
    const lobby = createLiveSession({
      roomKey: 'academy-lobby',
      role,
      clientId: lobbyClientIdRef.current,
      onMessage: (message) => lobbyHandlerRef.current?.(message),
    })
    lobbyRef.current = lobby
    if (role === 'coach') {
      broadcastClassrooms(stateRef.current.classrooms)
    } else {
      lobby.send('lobby:hello', { studentId: session.studentId || session.profile?.id, name: session.name })
    }
    return () => {
      lobby.close()
      if (lobbyRef.current === lobby) lobbyRef.current = null
    }
  }, [liveMode, role, session, broadcastClassrooms])

  useEffect(() => {
    if (!liveMode || role !== 'coach' || !session) return
    broadcastClassrooms(state.classrooms)
  }, [liveMode, role, session, state.classrooms, broadcastClassrooms])

  const joinLiveClassroom = useCallback((classroomId, preferredLevel) => {
    if (role !== 'student' || !student) return
    setJoinRequests((prev) => (prev[classroomId] ? prev : { ...prev, [classroomId]: Date.now() }))
    lobbyRef.current?.send('lobby:join', {
      studentId: String(student.id),
      name: `${student.firstName || ''} ${student.lastName || ''}`.trim() || 'Student',
      classroomId: classroomId || null,
      preferredLevel: LEVELS.includes(preferredLevel) ? preferredLevel : student.level || LEVELS[0],
    })
  }, [role, student])

  // Coach → every student device: the classroom is over (regardless of which session tab the coach was viewing).
  const announceClassEnded = useCallback((classroomId, payload = {}) => {
    if (role !== 'coach' || !classroomId) return
    lobbyRef.current?.send('lobby:ended', {
      classroomId,
      reason: payload.reason === 'exit' ? 'exit' : 'ended',
      message: payload.message || 'Class ended by your coach. Thank you for attending!',
      at: Date.now(),
    })
    setJoinRequests((prev) => {
      if (!prev[classroomId]) return prev
      const next = { ...prev }
      delete next[classroomId]
      return next
    })
  }, [role])

  const lobbyClassrooms = useMemo(() => Object.values(lobbyClassroomsByOwner).flat(), [lobbyClassroomsByOwner])
  // In live mode the student only sees classrooms announced by the coach's lobby; the coach owns the source of truth.
  const effectiveClassrooms = role === 'student' && liveMode ? lobbyClassrooms : state.classrooms

  const authValue = useMemo(() => ({
    session,
    role,
    coach,
    student,
    isAuthenticated: Boolean(session && (role === 'coach' || student)),
    authLoading,
    login,
    loginStudent,
    logout,
  }), [session, role, coach, student, authLoading, login, loginStudent, logout])
  const dataValue = useMemo(() => ({
    state,
    students: state.students,
    classrooms: effectiveClassrooms,
    waitingRoom: state.waitingRoom,
    preferences: state.preferences,
    liveMode,
    joinRequests,
    endedClassrooms,
    studentsLoading: liveStudents.loading,
    studentsError: liveStudents.error,
    studentsLoadedAt: liveStudents.loadedAt,
    refreshStudents,
    createClassroom,
    admitStudent,
    dismissWaiting,
    reassignStudent,
    ensureClassroomSession,
    joinLiveClassroom,
    announceClassEnded,
    addNote,
    endClassroom,
    addMaterial,
    updateStudent,
    setStudentLock,
    updatePreferences,
    resetDemo,
  }), [state, effectiveClassrooms, joinRequests, endedClassrooms, liveMode, liveStudents, refreshStudents, createClassroom, admitStudent, dismissWaiting, reassignStudent, ensureClassroomSession, joinLiveClassroom, announceClassEnded, addNote, endClassroom, addMaterial, updateStudent, setStudentLock, updatePreferences, resetDemo])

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
