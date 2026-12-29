import { STORAGE_KEYS } from './portalStorage.js'

export const LEVELS = ['Classroom-1', 'Classroom-2', 'Classroom-3', 'Classroom-4']

export const LEVEL_META = {
  'Classroom-1': { color: '#22c55e', soft: 'rgba(34,197,94,0.14)', blurb: 'First steps: rules, piece play and simple mates' },
  'Classroom-2': { color: '#38bdf8', soft: 'rgba(56,189,248,0.14)', blurb: 'Tactics, opening principles and endgame basics' },
  'Classroom-3': { color: '#f59e0b', soft: 'rgba(245,158,11,0.16)', blurb: 'Structured openings, calculation and positional play' },
  'Classroom-4': { color: '#a78bfa', soft: 'rgba(167,139,250,0.16)', blurb: 'Tournament preparation, deep analysis and repertoire' },
}

// Type of class from the academy database (public.students.class_type).
export const CLASS_TYPES = ['Online', 'Offline', 'Both']

export const CLASS_TYPE_META = {
  Online: { color: '#0ea5e9', soft: 'rgba(14,165,233,0.14)' },
  Offline: { color: '#16a34a', soft: 'rgba(22,163,74,0.14)' },
  Both: { color: '#d97706', soft: 'rgba(217,119,6,0.16)' },
}

export const LEGACY_LEVEL_MAP = {
  Beginner: 'Classroom-1',
  Intermediate: 'Classroom-2',
  Advanced: 'Classroom-3',
  Master: 'Classroom-4',
}

export const STATE_VERSION = 3
// Browser storage is namespaced per portal build (see portalStorage.js) so the
// coach and student builds never share local state on the same device.
export const STORAGE_KEY = STORAGE_KEYS.demoState
// Live mode (Supabase configured) keeps its own local storage so the demo seed
// data never mixes with real students.
export const LIVE_STORAGE_KEY = STORAGE_KEYS.liveState
export const SESSION_KEY = STORAGE_KEYS.demoSession
export const INITIAL_STUDENT_PASSWORD = 'gambit@123'

function daysAgoIso(days, hour = 17, minute = 0) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

export const SEED_STUDENTS = [
  { id: 'stu-1', firstName: 'Aarav', lastName: 'Sharma', email: 'aarav.sharma@example.com', parentName: 'Rohit Sharma', parentPhone: '+91 98400 11001', dob: '2013-04-18', level: 'Classroom-1', classType: 'Offline', active: true, demographicsLocked: false },
  { id: 'stu-2', firstName: 'Diya', lastName: 'Patel', email: 'diya.patel@example.com', parentName: 'Nikhil Patel', parentPhone: '+91 98400 11002', dob: '2012-11-02', level: 'Classroom-1', classType: 'Online', active: true, demographicsLocked: false },
  { id: 'stu-3', firstName: 'Vihaan', lastName: 'Reddy', email: 'vihaan.reddy@example.com', parentName: 'Sandeep Reddy', parentPhone: '+91 98400 11003', dob: '2014-01-27', level: 'Classroom-1', classType: 'Offline', active: true, demographicsLocked: true },
  { id: 'stu-4', firstName: 'Ananya', lastName: 'Iyer', email: 'ananya.iyer@example.com', parentName: 'Lakshmi Iyer', parentPhone: '+91 98400 11004', dob: '2011-06-09', level: 'Classroom-2', classType: 'Both', active: true, demographicsLocked: false },
  { id: 'stu-5', firstName: 'Kabir', lastName: 'Nair', email: 'kabir.nair@example.com', parentName: 'Deepak Nair', parentPhone: '+91 98400 11005', dob: '2010-09-14', level: 'Classroom-2', classType: 'Online', active: true, demographicsLocked: false },
  { id: 'stu-6', firstName: 'Meera', lastName: 'Krishnan', email: 'meera.krishnan@example.com', parentName: 'Priya Krishnan', parentPhone: '+91 98400 11006', dob: '2012-02-21', level: 'Classroom-2', classType: 'Offline', active: true, demographicsLocked: false },
  { id: 'stu-7', firstName: 'Rohan', lastName: 'Verma', email: 'rohan.verma@example.com', parentName: 'Amit Verma', parentPhone: '+91 98400 11007', dob: '2009-07-30', level: 'Classroom-3', classType: 'Both', active: true, demographicsLocked: false },
  { id: 'stu-8', firstName: 'Isha', lastName: 'Menon', email: 'isha.menon@example.com', parentName: 'Suresh Menon', parentPhone: '+91 98400 11008', dob: '2010-12-05', level: 'Classroom-3', classType: 'Online', active: true, demographicsLocked: true },
  { id: 'stu-9', firstName: 'Arjun', lastName: 'Rao', email: 'arjun.rao@example.com', parentName: 'Vikram Rao', parentPhone: '+91 98400 11009', dob: '2009-03-12', level: 'Classroom-3', classType: 'Offline', active: true, demographicsLocked: false },
  { id: 'stu-10', firstName: 'Saanvi', lastName: 'Gupta', email: 'saanvi.gupta@example.com', parentName: 'Neha Gupta', parentPhone: '+91 98400 11010', dob: '2008-08-19', level: 'Classroom-4', classType: 'Online', active: true, demographicsLocked: false },
  { id: 'stu-11', firstName: 'Aditya', lastName: 'Kulkarni', email: 'aditya.kulkarni@example.com', parentName: 'Mohan Kulkarni', parentPhone: '+91 98400 11011', dob: '2008-05-26', level: 'Classroom-4', classType: 'Both', active: true, demographicsLocked: false },
  { id: 'stu-12', firstName: 'Tara', lastName: 'Subramanian', email: 'tara.subramanian@example.com', parentName: 'Kavita Subramanian', parentPhone: '+91 98400 11012', dob: '2009-10-08', level: 'Classroom-4', classType: 'Offline', active: true, demographicsLocked: false },
  { id: 'stu-13', firstName: 'Neel', lastName: 'Joshi', email: 'neel.joshi@example.com', parentName: 'Rakesh Joshi', parentPhone: '+91 98400 11013', dob: '2013-12-01', level: 'Classroom-1', classType: 'Online', active: true, demographicsLocked: false },
  { id: 'stu-14', firstName: 'Zara', lastName: 'Khan', email: 'zara.khan@example.com', parentName: 'Imran Khan', parentPhone: '+91 98400 11014', dob: '2011-04-22', level: 'Classroom-2', classType: 'Both', active: true, demographicsLocked: false },
]

function buildClassroom(classIndex, spec, students) {
  const createdAt = daysAgoIso(spec.daysAgo, spec.hour ?? 17)
  const sessions = {}
  const attendance = {}

  LEVELS.forEach((level) => {
    const enrolled = students.filter((student) => student.level === level).map((student) => student.id)
    sessions[level] = {
      capacity: spec.capacity ?? 15,
      durationMin: spec.durationMin,
      studentIds: enrolled,
    }
    enrolled.forEach((studentId, studentIndex) => {
      const attended = spec.status === 'live'
        ? true
        : (studentIndex + classIndex) % 6 !== 1
      const minutes = attended ? Math.max(20, spec.durationMin - ((studentIndex + classIndex) % 3) * 10) : 0
      const games = attended ? 1 + ((studentIndex + classIndex * 2) % 4) : 0
      attendance[studentId] = { studentId, level, attended, minutes, games }
    })
  })

  const liveAttendance = spec.status === 'live' ? Object.keys(attendance).length : 0

  return {
    id: spec.id,
    title: spec.title,
    status: spec.status,
    createdAt,
    scheduledAt: spec.scheduledAt ?? createdAt,
    durationMin: spec.durationMin,
    visibility: 'public',
    openToAll: true,
    notifyByEmail: spec.notifyByEmail ?? false,
    sessions,
    attendance: spec.status === 'live'
      ? Object.fromEntries(Object.entries(attendance).map(([id, row]) => [id, row.attended ? row : { ...row, minutes: 0, games: 0 }]))
      : attendance,
    liveJoined: liveAttendance,
    notes: spec.notes ?? [],
    materials: spec.materials ?? [],
  }
}

export function createSeedState() {
  const students = SEED_STUDENTS.map((student, index) => ({
    ...student,
    username: `gambit_${index + 1}`,
    password: INITIAL_STUDENT_PASSWORD,
  }))
  const classrooms = [
    buildClassroom(0, {
      id: 'cls-live-tactics',
      title: 'Sunday Tactics Lab',
      status: 'live',
      daysAgo: 0,
      hour: 16,
      durationMin: 90,
      notifyByEmail: true,
      notes: [
        { id: 'n-1', author: 'Coach Karthik', text: 'Focus today: forcing moves, pins and discovered attacks.', at: daysAgoIso(0, 16, 12) },
        { id: 'n-2', author: 'Coach Karthik', text: 'Classroom-4: review the two knight endgame positions from the study drawer.', at: daysAgoIso(0, 16, 30) },
      ],
      materials: [
        { id: 'm-1', kind: 'PGN', title: 'Sunday Tactics — set 1', detail: '24 puzzles · 12 positions per classroom group' },
        { id: 'm-2', kind: 'PDF', title: 'Pins & discovered attacks worksheet', detail: 'Printable worksheet for parents' },
        { id: 'm-3', kind: 'Study', title: 'Masterbase — tactical motifs', detail: 'Studies / Classroom-1 to Classroom-4' },
      ],
    }, students),
    buildClassroom(1, { id: 'cls-1', title: 'Opening Repertoire — Italian Game', status: 'completed', daysAgo: 2, hour: 18, durationMin: 75, notifyByEmail: true }, students),
    buildClassroom(2, { id: 'cls-2', title: 'Endgame Fundamentals', status: 'completed', daysAgo: 5, hour: 17, durationMin: 60 }, students),
    buildClassroom(3, { id: 'cls-3', title: 'Middlegame Planning Workshop', status: 'completed', daysAgo: 9, hour: 19, durationMin: 90 }, students),
    buildClassroom(4, { id: 'cls-4', title: 'Blunder Prevention Clinic', status: 'completed', daysAgo: 14, hour: 17, durationMin: 60, notifyByEmail: true }, students),
    buildClassroom(5, { id: 'cls-5', title: 'Puzzle Rush Review', status: 'completed', daysAgo: 21, hour: 18, durationMin: 45 }, students),
    buildClassroom(6, { id: 'cls-6', title: 'Tournament Preparation Camp', status: 'completed', daysAgo: 33, hour: 16, durationMin: 120 }, students),
    buildClassroom(7, { id: 'cls-7', title: 'Classroom-1 Piece Coordination', status: 'completed', daysAgo: 49, hour: 17, durationMin: 60 }, students),
    buildClassroom(8, { id: 'cls-8', title: 'Opening Traps & Refutations', status: 'completed', daysAgo: 62, hour: 18, durationMin: 75 }, students),
  ]

  return {
    version: STATE_VERSION,
    coach: { name: 'Coach Karthik', email: 'coach@gambitchessacademy.com' },
    students,
    classrooms,
    waitingRoom: [
      { studentId: 'stu-2', since: new Date(Date.now() - 4 * 60000).toISOString(), preferredLevel: 'Classroom-1' },
      { studentId: 'stu-6', since: new Date(Date.now() - 7 * 60000).toISOString(), preferredLevel: 'Classroom-2' },
      { studentId: 'stu-9', since: new Date(Date.now() - 2 * 60000).toISOString(), preferredLevel: 'Classroom-3' },
      { studentId: 'stu-13', since: new Date(Date.now() - 9 * 60000).toISOString(), preferredLevel: 'Classroom-1' },
    ],
    preferences: {
      parentsCanViewReports: true,
      emailAttendanceToParents: true,
    },
  }
}

export function normalizeLevel(value) {
  if (LEVELS.includes(value)) return value
  return LEGACY_LEVEL_MAP[value] || LEVELS[0]
}

function migrateState(state) {
  const students = state.students.map((student) => ({ ...student, level: normalizeLevel(student.level) }))
  const classrooms = state.classrooms.map((classroom) => {
    const sessions = {}
    LEVELS.forEach((level) => {
      const legacyKey = Object.keys(LEGACY_LEVEL_MAP).find((old) => LEGACY_LEVEL_MAP[old] === level)
      sessions[level] = classroom.sessions?.[level] || classroom.sessions?.[legacyKey] || {
        capacity: 15,
        durationMin: classroom.durationMin || 60,
        studentIds: [],
      }
    })
    const attendance = Object.fromEntries(
      Object.entries(classroom.attendance || {}).map(([id, row]) => [id, { ...row, level: normalizeLevel(row.level) }]),
    )
    return { ...classroom, sessions, attendance }
  })
  const waitingRoom = (state.waitingRoom || []).map((entry) => ({ ...entry, preferredLevel: normalizeLevel(entry.preferredLevel) }))
  return { ...state, version: STATE_VERSION, students, classrooms, waitingRoom }
}

// Starting state for Supabase (live) mode: no demo students, classrooms or
// waiting-room entries. Real students are loaded from the shared `students` table.
export function createLiveState() {
  return {
    version: STATE_VERSION,
    coach: { name: '', email: '' },
    students: [],
    classrooms: [],
    waitingRoom: [],
    preferences: {
      parentsCanViewReports: true,
      emailAttendanceToParents: true,
    },
  }
}

// Maps a row of the shared public.students table to the portal's student model.
export function mapLiveStudent(row) {
  return {
    id: String(row.id),
    firstName: String(row.f_name || '').trim(),
    lastName: String(row.l_name || '').trim(),
    email: row.email || '',
    parentName: String(row.parent_name || '').trim(),
    parentPhone: row.parent_phone || '',
    emergencyPhone: row.emergency_phone || '',
    dob: row.dob || '',
    level: normalizeLevel(String(row.skills || '').trim()),
    skills: row.skills || '',
    classType: String(row.class_type || '').trim(),
    category: row.category || '',
    batch: String(row.batch || '').trim(),
    schoolName: String(row.school_name || '').trim(),
    fideRating: row.fide_rating || 0,
    active: String(row.status || 'active').toLowerCase() === 'active',
    demographicsLocked: true,
    readOnly: true,
    source: 'supabase',
  }
}

export function loadState(storageKey = STORAGE_KEY, fallback = createSeedState) {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && parsed.version >= 2 && Array.isArray(parsed.students) && Array.isArray(parsed.classrooms)) {
        if (parsed.version < STATE_VERSION) return migrateState(parsed)
        const hasLegacy = parsed.students.some((student) => !LEVELS.includes(student.level))
        return hasLegacy ? migrateState(parsed) : parsed
      }
    }
  } catch {
    /* corrupt storage - fall back to fresh seed */
  }
  return fallback()
}

export function saveState(state, storageKey = STORAGE_KEY) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    /* storage unavailable / quota — demo continues in memory */
  }
}

export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function formatHours(minutes) {
  return `${(Math.max(0, Number(minutes) || 0) / 60).toFixed(1)}h`
}

export function formatDate(value, options = {}) {
  if (!value) return '—'
  const date = typeof value === 'string' ? new Date(value) : value
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...options })
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return `${formatDate(date)} · ${date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
}

export function formatTimeAgo(value) {
  const ms = Date.now() - new Date(value).getTime()
  const mins = Math.max(0, Math.round(ms / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function initials(student) {
  return `${student?.firstName?.[0] || ''}${student?.lastName?.[0] || ''}`.toUpperCase() || '?'
}

export function classroomDate(classroom) {
  return classroom.scheduledAt || classroom.createdAt
}

export function enrolledStudentIds(classroom) {
  const ids = new Set()
  LEVELS.forEach((level) => {
    ;(classroom.sessions[level]?.studentIds || []).forEach((id) => ids.add(id))
  })
  return [...ids]
}

export function attendedCount(classroom) {
  return Object.values(classroom.attendance || {}).filter((row) => row.attended).length
}

export function sumClassroomMinutes(classroom) {
  return Object.values(classroom.attendance || {}).reduce((sum, row) => sum + (row.minutes || 0), 0)
}

export function buildCsv(rows) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const text = String(cell ?? '')
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
        })
        .join(','),
    )
    .join('\n')
}

export function downloadTextFile(filename, content, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
