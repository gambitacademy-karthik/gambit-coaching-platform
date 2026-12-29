import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { navigate, useAuth, useData, useToast } from '../lib/store.jsx'
import { downloadTextFile, formatTimeAgo, initials, LEVEL_META, LEVELS, normalizeLevel } from '../lib/data.js'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { useLiveSession } from '../lib/liveSession.js'
import Icon from '../components/Icons.jsx'
import JitsiPanel from '../components/JitsiPanel.jsx'
import QuestionPrompt from '../components/QuestionPrompt.jsx'
import OnlineClassBoard, { ExpressionOverlay, createInitialBoardState, normalizeBoardState } from '@gambit/online-board'
import engineUrl from '@portal/engine-url'

const ROOM_TABS = [
  { id: 'moves', label: 'Moves', icon: 'list' },
  { id: 'chat', label: 'Chat', icon: 'message' },
  { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { id: 'participants', label: 'Participants', icon: 'users' },
  { id: 'response', label: 'Response', icon: 'play' },
  { id: 'engine', label: 'Engine', icon: 'cpu' },
  { id: 'notes', label: 'Notes', icon: 'notes' },
]

const DRAWER_TABS = ['References', 'PDF', 'Masterbase', 'Studies']

const DRAWER_ITEMS = {
  References: [
    { id: 'ref-1', label: 'Italian Game — main line', meta: 'Opening · Giuoco Piano', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3' },
    { id: 'ref-2', label: 'King & queen mate', meta: 'Endgame · technique', fen: '8/8/8/8/8/2k5/8/K2Q4 w - - 0 1' },
    { id: 'ref-3', label: 'Rook & pawn finish', meta: 'Endgame · conversion', fen: '8/8/8/4k3/8/8/4P3/4K2R w K - 0 1' },
  ],
  PDF: [
    { id: 'pdf-1', label: 'Pins & discovered attacks — worksheet', meta: 'PDF · 6 pages', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
    { id: 'pdf-2', label: 'Back-rank mating patterns', meta: 'PDF · 4 pages', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' },
  ],
  Masterbase: [
    { id: 'mb-1', label: 'Scholar’s mate trap', meta: 'Masterbase · tactics', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4' },
    { id: 'mb-2', label: 'Central tension — middlegame', meta: 'Masterbase · strategy', fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8' },
  ],
  Studies: [
    { id: 'st-1', label: 'Studies / Classroom-1 — Tactical motifs', meta: 'Curriculum study', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3' },
    { id: 'st-2', label: 'Studies / Classroom-2 — Pawn structures', meta: 'Curriculum study', fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8' },
  ],
}

const DEMO_PUZZLE_LIBRARY = Object.entries(DRAWER_ITEMS).flatMap(([group, items]) =>
  items.map((item) => ({ ...item, group })),
)

const SEED_CHAT = []

const POLL_OPTIONS = ['Nf3', 'd4', 'Bc4', 'Qh5']
const SEED_VOTES = { Nf3: 7, d4: 5, Bc4: 3, Qh5: 2 }

function buildPgnText(boardState) {
  const moves = boardState?.moves || []
  if (!moves.length) return ''
  try {
    const game = new Chess()
    game.load(boardState.startFen)
    moves.forEach((move) => game.move({ from: move.from, to: move.to, promotion: move.promotion || 'q' }))
    return game.pgn()
  } catch {
    return moves.map((move, index) => `${index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : ''}${move.san || move.from + move.to}`).join(' ')
  }
}

function evalToWhitePercent(result) {
  if (!result) return 50
  if (result.scoreType === 'mate') return result.scoreWhite > 0 ? 100 : result.scoreWhite < 0 ? 0 : 50
  const cp = Math.max(-800, Math.min(800, result.scoreWhite || 0))
  return 50 + cp / 16
}

function playAlertBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    if (!window.__gambitAlertAudio) window.__gambitAlertAudio = new Ctx()
    const ctx = window.__gambitAlertAudio
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35)
    oscillator.connect(gain).connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.37)
  } catch {
    /* audio cue is optional */
  }
}

export default function LiveClassroom({ classroomId }) {
  const { role, student, session: authSession } = useAuth()
  const { classrooms, students, waitingRoom, admitStudent, addNote, endClassroom, endedClassrooms, announceClassEnded, ensureClassroomSession } = useData()
  const notify = useToast()
  const classroom = classrooms.find((item) => item.id === classroomId)
  const isStudent = role === 'student'
  // Only the classroom groups the coach actually opened exist in this classroom.
  const availableLevels = LEVELS.filter((item) => classroom?.sessions?.[item])

  const studentName = useMemo(() => {
    const fromRecord = `${student?.firstName || ''} ${student?.lastName || ''}`.trim()
    return fromRecord || authSession?.name || 'Student'
  }, [student, authSession])

  const [level, setLevel] = useState(() => {
    if (!isStudent) return availableLevels[0] || LEVELS[0]
    const assigned = classroom?.attendance?.[student?.id]?.level
    if (assigned && classroom?.sessions?.[assigned]) return assigned
    const home = normalizeLevel(student?.level)
    if (classroom?.sessions?.[home]) return home
    return availableLevels[0] || home
  })
  const [locked, setLocked] = useState(false)
  const [videoSize, setVideoSize] = useState('normal')
  const [movesVisible, setMovesVisible] = useState(true)
  const [boardExpanded, setBoardExpanded] = useState(false)
  const [activeTab, setActiveTab] = useState('moves')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState('References')
  const [boardState, setBoardState] = useState(() => createInitialBoardState())
  const boardStateRef = useRef(boardState)
  const [puzzleLibrary, setPuzzleLibrary] = useState(DEMO_PUZZLE_LIBRARY)
  const [puzzleIndex, setPuzzleIndex] = useState(-1)
  const [chat, setChat] = useState(SEED_CHAT)
  const [chatDraft, setChatDraft] = useState('')
  const [poll, setPoll] = useState({ voted: null, votes: SEED_VOTES })
  const [noteDraft, setNoteDraft] = useState('')
  const [alerts, setAlerts] = useState([])
  const [studentsSharing, setStudentsSharing] = useState({})
  const [coachQuestion, setCoachQuestion] = useState(null)
  const [studentQuestion, setStudentQuestion] = useState(null)
  const [studentExpression, setStudentExpression] = useState(null)
  const [sessionEnded, setSessionEnded] = useState(null)
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [engineResult, setEngineResult] = useState(null)
  // The ended notice can arrive on the room channel (same session tab) or via the lobby (any session tab).
  const endedInfo = sessionEnded || (isStudent ? endedClassrooms?.[classroomId] : null)
  const recorderRef = useRef(null)
  const recordChunksRef = useRef([])
  const recordStreamRef = useRef(null)
  const liveMessageRef = useRef(null)

  const { send, transport } = useLiveSession({
    classroomId,
    level,
    role: isStudent ? 'student' : 'coach',
    onMessage: (message) => liveMessageRef.current?.(message),
  })

  useEffect(() => {
    boardStateRef.current = boardState
  }, [boardState])

  useEffect(() => {
    if (!availableLevels.length) return
    if (!availableLevels.includes(level)) setLevel(availableLevels[0])
  }, [availableLevels, level])

  useEffect(() => {
    if (isStudent || !classroom) return
    send('board:state', boardState)
  }, [boardState, isStudent, send, level, classroom])

  useEffect(() => {
    if (!isStudent || !classroom) return
    send('board:request', { studentId: student?.id, name: studentName })
    send('student:joined', { studentId: student?.id, name: studentName })
  }, [isStudent, classroom, level, send, student?.id, studentName])

  useEffect(() => {
    let active = true
    if (!isSupabaseConfigured || !supabase) return undefined
    supabase
      .from('coaching_puzzles')
      .select('id, title, meta, fen, solution, sort_order, group_name')
      .order('sort_order', { ascending: true })
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data) || !data.length) return
        const rows = data
          .filter((row) => Boolean(row.fen))
          .map((row, index) => ({
            id: row.id || `sb-${index}`,
            label: row.title || `Puzzle ${index + 1}`,
            meta: row.meta || 'Supabase puzzle',
            fen: row.fen,
            solution: row.solution || '',
            group: DRAWER_TABS.includes(row.group_name) ? row.group_name : 'References',
          }))
        if (rows.length) setPuzzleLibrary(rows)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!recording) return undefined
    const timer = window.setInterval(() => setRecordingSeconds((seconds) => seconds + 1), 1000)
    return () => window.clearInterval(timer)
  }, [recording])

  useEffect(() => () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop()
    } catch {
      /* ignore */
    }
    try {
      recordStreamRef.current?.getTracks().forEach((track) => track.stop())
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (!endedInfo) return undefined
    const timer = window.setTimeout(() => navigate('/student'), 3000)
    return () => window.clearTimeout(timer)
  }, [endedInfo])

  const studentById = useMemo(() => Object.fromEntries(students.map((item) => [item.id, item])), [students])

  if ((!classroom && !(isStudent && endedInfo)) || (isStudent && classroom && !classroom.attendance?.[student?.id] && !endedInfo)) {
    return (
      <div className="page">
        <button type="button" className="back-link" onClick={() => navigate(isStudent ? '/student' : '/')}>
          <Icon name="chevronLeft" size={16} /> Back
        </button>
        <div className="empty-state card">
          <Icon name="calendar" size={26} />
          <strong>{classroom ? 'You are not enrolled in this classroom' : 'Live classroom not found'}</strong>
          <p>Return to your classroom list and choose a class assigned to you.</p>
        </div>
      </div>
    )
  }

  const levelMeta = LEVEL_META[level] || LEVEL_META[LEVELS[0]]
  const sessionData = classroom?.sessions?.[level] || { durationMin: classroom?.durationMin || 60, studentIds: [], capacity: 15 }
  const levelStudents = (sessionData.studentIds || []).map((id) => studentById[id]).filter(Boolean)
  const attendanceRows = Object.values(classroom?.attendance || {})
    .filter((row) => row.level === level && studentById[row.studentId])
    .map((row) => ({ ...row, student: studentById[row.studentId] }))
  const leaderboard = [...attendanceRows].filter((row) => row.attended).sort((a, b) => b.games - a.games || b.minutes - a.minutes)

  const moveHistory = boardState.moves || []
  const movePairs = []
  for (let index = 0; index < moveHistory.length; index += 2) {
    movePairs.push({ number: index / 2 + 1, white: moveHistory[index], black: moveHistory[index + 1] || null })
  }

  const pollTotal = Object.values(poll.votes).reduce((sum, value) => sum + value, 0) || 1
  const visibleTabs = ROOM_TABS.filter((tab) => !isStudent || !['notes', 'engine'].includes(tab.id))
  const effectiveTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : 'moves'
  const drawerItems = puzzleLibrary.filter((item) => (item.group || 'References') === drawerTab)
  const currentPuzzle = puzzleIndex >= 0 ? puzzleLibrary[puzzleIndex] : null
  const canPrevPuzzle = !isStudent && puzzleIndex > 0
  const canNextPuzzle = !isStudent && puzzleIndex < puzzleLibrary.length - 1
  const puzzleLabel = currentPuzzle ? `${puzzleIndex + 1}/${puzzleLibrary.length} · ${currentPuzzle.label}` : ''

  function applyBoardState(nextState) {
    const normalized = normalizeBoardState(nextState)
    boardStateRef.current = normalized
    setBoardState(normalized)
  }

  function loadPuzzleAt(index, libraryOverride) {
    if (isStudent) return
    const library = libraryOverride || puzzleLibrary
    const item = library[index]
    if (!item) return
    const current = boardStateRef.current
    setPuzzleIndex(index)
    setDrawerOpen(false)
    setEngineResult(null)
    applyBoardState({
      ...createInitialBoardState(),
      startFen: item.fen,
      orientation: current.orientation,
      showAllCoordinates: current.showAllCoordinates,
    })
    notify(`Loaded puzzle ${index + 1}/${library.length}: ${item.label}`, 'info')
  }

  function handlePuzzleStep(delta) {
    if (isStudent) return
    const next = puzzleIndex + delta
    if (next < 0 || next >= puzzleLibrary.length) return
    loadPuzzleAt(next)
  }

  function handleLoadPosition(item) {
    if (isStudent) return
    let library = puzzleLibrary
    let index = library.findIndex((entry) => entry.id === item.id)
    if (index === -1) {
      library = [...library, item]
      setPuzzleLibrary(library)
      index = library.length - 1
    }
    loadPuzzleAt(index, library)
  }

  function addCoachAlert(payload) {
    const entry = {
      ...payload,
      id: `${payload.studentId || 'student'}-${payload.type || 'alert'}-${payload.at || Date.now()}`,
      receivedAt: Date.now(),
      studentName: payload.studentName || 'Student',
      severity: payload.severity || 'warning',
    }
    if (payload.type === 'share_on') {
      setStudentsSharing((current) => ({ ...current, [payload.studentId]: true }))
      setAlerts((current) => [entry, ...current].slice(0, 8))
      notify(`${entry.studentName} is sharing the screen.`, 'success')
      return
    }
    if (payload.type === 'share_off') {
      setStudentsSharing((current) => ({ ...current, [payload.studentId]: false }))
    }
    setAlerts((current) => [entry, ...current].slice(0, 12))
    notify(`${entry.studentName}: ${payload.message || 'Proctoring alert'}`, 'error')
    if (payload.severity !== 'info') playAlertBeep()
  }

  function handleLiveMessage(message) {
    if (!message || !message.type) return
    if (isStudent) {
      if (message.role === 'student') return
      switch (message.type) {
        case 'board:state':
          applyBoardState(message.payload)
          break
        case 'session:lock':
          setLocked(Boolean(message.payload))
          break
        case 'question:ask':
          setStudentQuestion(message.payload)
          break
        case 'question:clear':
          setStudentQuestion((current) => (!current || current.id === message.payload?.id ? null : current))
          break
        case 'expression:send': {
          const payload = message.payload || {}
          const target = payload.recipients
          const forMe = target === 'all' || (Array.isArray(target) && target.includes(student?.id))
          if (forMe) setStudentExpression({ ...payload, key: message.id || `${Date.now()}` })
          break
        }
        case 'session:end': {
          const payload = message.payload || {}
          if (classroom) endClassroom(classroom.id)
          setSessionEnded({
            reason: payload.reason === 'exit' ? 'exit' : 'ended',
            message: payload.message || 'Your coach has closed the classroom.',
            at: Date.now(),
          })
          break
        }
        default:
          break
      }
      return
    }
    switch (message.type) {
      case 'board:request':
        send('board:state', boardStateRef.current)
        break
      case 'session:alert':
        addCoachAlert(message.payload || {})
        break
      case 'question:answer': {
        const payload = message.payload || {}
        setCoachQuestion((current) => {
          if (!current || current.question.id !== payload.questionId) return current
          if (current.answers.some((answer) => answer.studentId === payload.studentId && answer.at === payload.at)) return current
          return { ...current, answers: [...current.answers, payload] }
        })
        const awarded = payload.awarded > 0 ? `+${payload.awarded}` : payload.awarded < 0 ? `${payload.awarded}` : '0'
        const verdict = payload.correct === true ? 'Correct' : payload.correct === false ? 'Wrong' : 'Submitted'
        notify(`${payload.studentName || 'Student'} answered — ${verdict} (${awarded} pts)`, payload.correct === false ? 'info' : 'success')
        break
      }
      case 'student:joined':
        notify(`${message.payload?.name || 'A student'} joined the live session.`, 'info')
        break
      default:
        break
    }
  }
  liveMessageRef.current = handleLiveMessage

  function handleBoardChange(nextState) {
    if (isStudent) return
    applyBoardState(nextState)
  }

  // Leaving the live room never ends the classroom — only "End Classroom" does that for students.
  function handleExit() {
    if (isStudent) {
      navigate('/student')
      return
    }
    setCoachQuestion(null)
    setRecording(false)
    notify('You exited the live room. The classroom is still live for students until you end it.', 'info')
    navigate('/')
  }

  function handleEndClassroom() {
    if (isStudent) return
    const confirmed = window.confirm('End this classroom for all students? They will be removed from the live room.')
    if (!confirmed) return
    const endPayload = { reason: 'ended', message: 'Class ended by your coach. Thank you for attending!' }
    announceClassEnded(classroom.id, endPayload)
    send('session:end', { ...endPayload, classroomId: classroom.id, level, at: Date.now() })
    endClassroom(classroom.id)
    setCoachQuestion(null)
    setRecording(false)
    notify('Classroom ended for all students.', 'success')
    navigate('/')
  }

  function handleToggleLock(nextLocked) {
    setLocked(nextLocked)
    if (!isStudent) send('session:lock', nextLocked)
    notify(
      nextLocked
        ? 'Student view locked — students can no longer see or hear the video.'
        : 'Coach View restored — students can see and hear the video again.',
      nextLocked ? 'info' : 'success',
    )
  }

  function handleProctorAlert(alertPayload) {
    if (!isStudent || !classroom) return
    send('session:alert', {
      ...alertPayload,
      studentId: student?.id,
      studentName,
      classroomId: classroom.id,
      level,
    })
  }

  function handleSendChat(event) {
    event.preventDefault()
    const text = chatDraft.trim()
    if (!text) return
    setChat((current) => [
      ...current,
      {
        id: `c-${Date.now()}`,
        author: isStudent ? `${student?.firstName || 'Student'}` : 'Coach',
        role: isStudent ? 'student' : 'coach',
        text,
        at: new Date().toISOString(),
      },
    ])
    setChatDraft('')
  }

  function handleVote(option) {
    if (poll.voted) return
    setPoll((current) => ({ voted: option, votes: { ...current.votes, [option]: (current.votes[option] || 0) + 1 } }))
    notify(`Response recorded: ${option}`, 'success')
  }

  function handleAdmit(entry) {
    const target = studentById[entry.studentId]
    const preferred = classroom.sessions?.[entry.preferredLevel] ? entry.preferredLevel : level
    const result = admitStudent(entry.studentId, preferred)
    if (!result) notify('No live classroom available.', 'error')
    else notify(`${target?.firstName || entry.name || 'Student'} admitted to the ${result.level} session.`, 'success')
  }

  function handleAddNote(event) {
    event.preventDefault()
    if (!noteDraft.trim()) return
    addNote(classroom.id, noteDraft)
    setNoteDraft('')
    notify('Note saved.', 'success')
  }

  function handleDownloadPgn() {
    if (!moveHistory.length) {
      notify('No moves to download yet.', 'info')
      return
    }
    const pgn = buildPgnText(boardState)
    const safeTitle = classroom.title.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'classroom'
    downloadTextFile(`${safeTitle}-${level}.pgn`, pgn, 'application/x-chess-pgn;charset=utf-8')
    notify('PGN downloaded.', 'success')
  }

  function handleAskQuestion(questionPayload) {
    if (isStudent) return
    const question = {
      id: `q-${Date.now().toString(36)}`,
      ...questionPayload,
      fromName: 'Coach',
      askedAt: Date.now(),
    }
    setCoachQuestion({ question, answers: [] })
    send('question:ask', question)
    notify(`Question sent to students: “${question.title}”`, 'success')
  }

  function handleEndQuestion() {
    if (!coachQuestion) return
    send('question:clear', { id: coachQuestion.question.id })
    setCoachQuestion(null)
    notify('Question ended.', 'info')
  }

  function handleAnswerSubmit(outcome) {
    if (!studentQuestion) return
    send('question:answer', {
      questionId: studentQuestion.id,
      studentId: student?.id,
      studentName,
      ...outcome,
      at: new Date().toISOString(),
    })
  }

  function handleSendExpression(expressionPayload) {
    if (isStudent) return
    const expression = {
      ...expressionPayload,
      id: `exp-${Date.now().toString(36)}`,
      fromName: 'Coach',
      at: new Date().toISOString(),
    }
    send('expression:send', expression)
    const count = expression.recipients === 'all'
      ? 'all students'
      : `${expression.recipients.length} student${expression.recipients.length === 1 ? '' : 's'}`
    notify(`Expression sent to ${count}.`, 'success')
  }

  async function toggleRecording() {
    if (isStudent) return
    if (recording) {
      try {
        recorderRef.current?.stop()
      } catch {
        setRecording(false)
      }
      return
    }
    try {
      if (!navigator.mediaDevices?.getDisplayMedia || typeof window.MediaRecorder === 'undefined') {
        notify('Screen recording is not supported in this browser.', 'error')
        return
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true })
      recordStreamRef.current = stream
      const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      const mimeType = candidates.find((type) => window.MediaRecorder.isTypeSupported?.(type)) || ''
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      recorderRef.current = recorder
      recordChunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size) recordChunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        try {
          stream.getTracks().forEach((track) => track.stop())
        } catch {
          /* ignore */
        }
        recordStreamRef.current = null
        const blob = new Blob(recordChunksRef.current, { type: mimeType || 'video/webm' })
        recordChunksRef.current = []
        setRecording(false)
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          const stamp = new Date().toISOString().replace(/[:.]/g, '-')
          const safeTitle = classroom.title.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'classroom'
          link.href = url
          link.download = `${safeTitle}-${level}-${stamp}.webm`
          document.body.appendChild(link)
          link.click()
          link.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 5000)
          notify('Screen recording saved as WebM.', 'success')
        } else {
          notify('Recording was empty — nothing was saved.', 'info')
        }
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        try {
          if (recorder.state !== 'inactive') recorder.stop()
        } catch {
          /* ignore */
        }
      })
      recorder.start(1000)
      setRecordingSeconds(0)
      setRecording(true)
      notify('Screen recording started — choose a tab, window or entire screen.', 'info')
    } catch (error) {
      if (error?.name !== 'NotAllowedError' && error?.name !== 'AbortError') {
        notify('Screen recording could not start.', 'error')
      }
      setRecording(false)
    }
  }

  function handleLevelSelect(nextLevel) {
    if (nextLevel === level) return
    // Coach can switch to any of Classroom-1…4; a group that was not opened at creation starts on demand.
    if (!classroom.sessions?.[nextLevel]) ensureClassroomSession(classroom.id, nextLevel)
    const fresh = createInitialBoardState()
    boardStateRef.current = fresh
    setBoardState(fresh)
    setAlerts([])
    setStudentsSharing({})
    setLocked(false)
    setCoachQuestion(null)
    setStudentQuestion(null)
    setPuzzleIndex(-1)
    setEngineResult(null)
    setActiveTab('moves')
    setRecording(false)
    setLevel(nextLevel)
  }

  if (isStudent && endedInfo) {
    const ended = endedInfo.reason === 'ended'
    return (
      <div className="classroom-ended-screen" role="alertdialog" aria-label={ended ? 'Classroom ended' : 'Classroom closed'}>
        <div className="classroom-ended-card">
          <span className={`classroom-ended-icon ${ended ? 'ended' : 'closed'}`}>
            <Icon name={ended ? 'check' : 'info'} size={30} />
          </span>
          <h2>{ended ? 'Classroom ended' : 'Classroom closed'}</h2>
          <p>{endedInfo.message}</p>
          <span className="muted small">Taking you back to My classrooms…</span>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/student')}>Go to My classrooms</button>
        </div>
      </div>
    )
  }

  return (
    <div className="live-page classroom-page">
      <header className="classroom-topbar">
        <div className="classroom-title-wrap">
          <h1>{classroom.title}</h1>
          <span className="status-badge live"><span className="pulse-dot" /> Live</span>
        </div>
        {isStudent ? (
          <button type="button" className="exit-classroom-btn secondary" onClick={handleExit}>Exit Classroom</button>
        ) : (
          <div className="classroom-topbar-actions">
            <button type="button" className="exit-classroom-btn secondary" onClick={handleExit}>Exit Classroom</button>
            <button type="button" className="exit-classroom-btn end" onClick={handleEndClassroom}>End Classroom</button>
          </div>
        )}
      </header>

      {!isStudent && (
        <div className="classroom-levelbar">
          <div className="level-tabs" role="tablist" aria-label="Classroom sessions">
            {LEVELS.map((item) => {
              const meta = LEVEL_META[item]
              const opened = Boolean(classroom.sessions?.[item])
              const count = classroom.sessions?.[item]?.studentIds?.length || 0
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={level === item}
                  className={`level-tab ${level === item ? 'active' : ''}${opened ? '' : ' not-open'}`}
                  title={opened ? `Switch to ${item}` : `Switch to ${item} — starts this classroom group`}
                  style={level === item ? { borderColor: meta.color, color: meta.color, background: meta.soft } : undefined}
                  onClick={() => handleLevelSelect(item)}
                >
                  {item} <span className="level-count">{opened ? count : '+'}</span>
                </button>
              )
            })}
          </div>
          <span className="levelbar-note muted small">
            {`${levelStudents.length} student${levelStudents.length === 1 ? '' : 's'} in ${level} · ${sessionData.durationMin} min · sync: ${transport === 'supabase-realtime' ? 'Supabase Realtime' : transport === 'broadcast-channel' ? 'same-browser demo' : 'local only'}`}
          </span>
        </div>
      )}

      <div className={`classroom-layout ${boardExpanded ? 'board-expanded' : ''}`}>
        <div className="classroom-main">
          {!isStudent && alerts.length > 0 && (
            <div className="proctor-alert-stack" role="alert" aria-live="assertive">
              {alerts.slice(0, 4).map((alert) => (
                <div key={alert.id} className={`proctor-alert ${alert.severity || 'warning'}`}>
                  <span className="proctor-alert-icon"><Icon name="shield" size={16} /></span>
                  <div className="proctor-alert-text">
                    <strong>{alert.studentName}</strong>
                    <span>{alert.message}</span>
                    <small>{new Date(alert.at || alert.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</small>
                  </div>
                  <button type="button" onClick={() => setAlerts((current) => current.filter((item) => item.id !== alert.id))} aria-label="Dismiss alert"><Icon name="close" size={14} /></button>
                </div>
              ))}
              {alerts.length > 1 && (
                <button type="button" className="proctor-clear-btn" onClick={() => setAlerts([])}>Clear all alerts</button>
              )}
            </div>
          )}

          <OnlineClassBoard
            value={boardState}
            onChange={handleBoardChange}
            readOnly={isStudent}
            showTools={!isStudent}
            title={`${level} session`}
            eyebrow={puzzleLabel ? `Online class board · Puzzle ${puzzleLabel}` : 'Online class board'}
            engineUrl={engineUrl}
            expanded={boardExpanded}
            onToggleExpand={isStudent ? undefined : () => setBoardExpanded((value) => !value)}
            onNotice={notify}
            onAskQuestion={handleAskQuestion}
            onSendExpression={handleSendExpression}
            onEngineUpdate={setEngineResult}
            students={levelStudents}
            recording={recording}
            recordingSeconds={recordingSeconds}
            onToggleRecording={toggleRecording}
            onPuzzlePrev={() => handlePuzzleStep(-1)}
            onPuzzleNext={() => handlePuzzleStep(1)}
            canPrevPuzzle={canPrevPuzzle}
            canNextPuzzle={canNextPuzzle}
            puzzleLabel={puzzleLabel}
          />
          {isStudent && (
            <p className="student-board-note"><Icon name="info" size={14} /> You are viewing your coach’s live board — moves, flip, blind mode, arrows and questions are mirrored from the coach.</p>
          )}
        </div>

        <aside className="classroom-side">
          <section className="classroom-side-card video-card">
            <div className="video-topline">
              <div className="video-topline-btns">
                <button type="button" className="mini-outline-btn" onClick={() => setVideoSize((value) => (value === 'normal' ? 'large' : 'normal'))}>
                  {videoSize === 'normal' ? 'Size' : 'Shrink'}
                </button>
              </div>
              {!isStudent ? (
                <button type="button" className="load-link-btn" onClick={() => setDrawerOpen(true)}>
                  <Icon name="chevronLeft" size={14} /> Load Games/Positions
                </button>
              ) : (
                <span className="muted small">Fixed classroom video</span>
              )}
            </div>

            <div className={`video-stage started jitsi-mode ${videoSize}`}>
              <JitsiPanel
                classroomId={classroom.id}
                level={level}
                locked={locked}
                onToggleLock={handleToggleLock}
                canControl={!isStudent}
                isStudent={isStudent}
                displayName={isStudent ? studentName : 'Coach'}
                onProctorAlert={handleProctorAlert}
              />
            </div>
          </section>

          {!isStudent && coachQuestion && (
            <section className="classroom-side-card active-question-card" aria-label="Live question">
              <div className="active-question-head">
                <div>
                  <p className="eyebrow">Live question</p>
                  <strong>{coachQuestion.question.title}</strong>
                </div>
                <button type="button" className="mini-outline-btn" onClick={handleEndQuestion}>End question</button>
              </div>
              <p className="muted small active-question-meta">
                {coachQuestion.question.timeSeconds}s · +{coachQuestion.question.points} / −{coachQuestion.question.negativePoints} · {coachQuestion.answers.length} response{coachQuestion.answers.length === 1 ? '' : 's'}
                {coachQuestion.question.solution ? ` · Solution: ${coachQuestion.question.solution}` : ''}
              </p>
              {coachQuestion.answers.length > 0 ? (
                <ul className="active-question-answers">
                  {coachQuestion.answers.map((answer, index) => (
                    <li key={`${answer.studentId || 'student'}-${answer.at || index}`} className={answer.correct === true ? 'right' : answer.correct === false ? 'wrong' : ''}>
                      <strong>{answer.studentName || studentById[answer.studentId]?.firstName || 'Student'}</strong>
                      <span>{answer.answer || (answer.timedOut ? 'No answer (time up)' : '—')}</span>
                      <em>{answer.awarded > 0 ? `+${answer.awarded}` : answer.awarded < 0 ? `${answer.awarded}` : '0'} pts</em>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">Waiting for student responses…</p>
              )}
            </section>
          )}

          <section className="classroom-side-card room-panel" aria-label="Classroom tools">
            <div className="room-tabs" role="tablist">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={effectiveTab === tab.id}
                  className={effectiveTab === tab.id ? 'active' : ''}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="room-tab-body">
              {effectiveTab === 'moves' && (
                <div className="moves-panel">
                  {!movesVisible ? (
                    <p className="muted small">Moves are hidden from participants.</p>
                  ) : movePairs.length === 0 ? (
                    <p className="muted small">No moves yet. {isStudent ? 'Watch the board as your coach plays.' : 'Click a piece on the board to start playing.'}</p>
                  ) : (
                    <ol className="move-list">
                      {movePairs.map((pair) => (
                        <li key={pair.number}>
                          <span className="move-num">{pair.number}.</span>
                          <span className="move-san">{pair.white?.san || ''}</span>
                          <span className="move-san">{pair.black?.san || ''}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {effectiveTab === 'chat' && (
                <div className="chat-panel">
                  <div className="chat-messages">
                    {chat.length === 0 && <p className="muted small">No messages yet. Say hello to the classroom.</p>}
                    {chat.map((message) => (
                      <div key={message.id} className={`chat-message ${message.role === 'coach' ? 'coach' : ''}`}>
                        <div className="chat-meta"><strong>{message.author}</strong><span>{formatTimeAgo(message.at)}</span></div>
                        <p>{message.text}</p>
                      </div>
                    ))}
                  </div>
                  <form className="chat-form" onSubmit={handleSendChat}>
                    <input type="text" placeholder="Message the classroom…" value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} aria-label="Chat message" />
                    <button type="submit" className="chat-send-btn" aria-label="Send message"><Icon name="send" size={15} /></button>
                  </form>
                </div>
              )}

              {effectiveTab === 'leaderboard' && (
                <ul className="mini-list">
                  {leaderboard.length === 0 && <li className="muted small">No games recorded in this session yet.</li>}
                  {leaderboard.map((row, index) => (
                    <li key={row.studentId} className="mini-row">
                      <span className={`rank rank-${index + 1}`}>{index + 1}</span>
                      <span className="avatar xs" style={{ background: levelMeta.soft, color: levelMeta.color }}>{initials(row.student)}</span>
                      <span className="mini-name">{row.student.firstName} {row.student.lastName}</span>
                      <span className="mini-stat">{row.games} games</span>
                    </li>
                  ))}
                </ul>
              )}

              {effectiveTab === 'participants' && (
                <div className="participants-panel">
                  <div className="subsection-head"><strong>{level} participants</strong><span className="muted small">{levelStudents.length} enrolled</span></div>
                  <ul className="mini-list">
                    {levelStudents.map((participant) => {
                      const row = classroom.attendance?.[participant.id]
                      const sharing = studentsSharing[participant.id]
                      return (
                        <li key={participant.id} className="mini-row">
                          <span className={`online-dot ${row?.attended ? 'on' : ''}`} />
                          <span className="avatar xs" style={{ background: levelMeta.soft, color: levelMeta.color }}>{initials(participant)}</span>
                          <span className="mini-name">{participant.firstName} {participant.lastName}{participant.id === student?.id ? ' (you)' : ''}</span>
                          <span className={`mini-stat ${sharing ? 'sharing-yes' : ''}`}>
                            {sharing === true ? 'Sharing screen' : sharing === false ? 'Not sharing' : row?.attended ? 'In class' : 'Invited'}
                          </span>
                        </li>
                      )
                    })}
                    {levelStudents.length === 0 && <li className="muted small">No students enrolled in this classroom yet.</li>}
                  </ul>

                  {!isStudent && (
                    <>
                      <div className="subsection-head waiting-subhead"><strong><span className="pulse-dot" /> Waiting room</strong><span className="muted small">{waitingRoom.length} queued</span></div>
                      <ul className="mini-list">
                        {waitingRoom.map((entry) => {
                          const target = studentById[entry.studentId]
                          const entryLevel = entry.preferredLevel || target?.level || level
                          const entryMeta = LEVEL_META[entryLevel] || levelMeta
                          return (
                            <li key={entry.studentId} className="mini-row">
                              <span className="avatar xs" style={{ background: entryMeta.soft, color: entryMeta.color }}>{initials(target || { firstName: entry.name || 'Student', lastName: '' })}</span>
                              <span className="mini-name">{target ? `${target.firstName} ${target.lastName}` : entry.name || entry.studentId}</span>
                              <span className="level-pill xs">{entryLevel}</span>
                              <button type="button" className="btn btn-primary btn-xs" onClick={() => handleAdmit(entry)}>Admit</button>
                            </li>
                          )
                        })}
                        {waitingRoom.length === 0 && <li className="muted small">Waiting room is empty.</li>}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {effectiveTab === 'response' && (
                <div className="poll-panel">
                  <p className="eyebrow">Quick response</p>
                  <h4>Best move for White in the current position?</h4>
                  <div className="poll-options">
                    {POLL_OPTIONS.map((option) => {
                      const count = poll.votes[option] || 0
                      const percent = Math.round((count / pollTotal) * 100)
                      return (
                        <button
                          key={option}
                          type="button"
                          className={`poll-option ${poll.voted === option ? 'voted' : ''}`}
                          onClick={() => handleVote(option)}
                          disabled={Boolean(poll.voted)}
                        >
                          <span className="poll-bar" style={{ width: `${percent}%` }} />
                          <span className="poll-label"><strong>{option}</strong><span>{count} votes · {percent}%</span></span>
                        </button>
                      )
                    })}
                  </div>
                  <p className="muted small">{poll.voted ? `You answered ${poll.voted}. ${pollTotal} students responded.` : `${pollTotal} students have responded so far.`}</p>
                </div>
              )}

              {effectiveTab === 'engine' && (
                <div className="engine-panel">
                  {engineResult ? (
                    <>
                      <div className="engine-eval">
                        <div className="engine-bar"><span style={{ width: `${evalToWhitePercent(engineResult)}%` }} /></div>
                        <div className="engine-eval-meta">
                          <strong>{engineResult.evalText || '0.00'}</strong>
                          <span>{engineResult.depth ? `Depth ${engineResult.depth}` : 'Stockfish'} · {engineResult.sideToMove === 'w' ? 'White' : 'Black'} to move{engineResult.bestSan ? ` · Best: ${engineResult.bestSan}` : ''}</span>
                        </div>
                      </div>
                      <ol className="engine-lines">
                        {(engineResult.lines || []).map((line) => (
                          <li key={line.multipv}>
                            <span>{line.evalText}</span>
                            <span>{line.pvSan?.length ? line.pvSan.join(' ') : line.pvUci.join(' ')}</span>
                          </li>
                        ))}
                        {(!engineResult.lines || engineResult.lines.length === 0) && <li><span>—</span><span>No lines yet.</span></li>}
                      </ol>
                      <p className="muted small engine-note"><Icon name="info" size={14} /> Live Stockfish analysis (coach only). Press E on the board to play the engine’s best move.</p>
                    </>
                  ) : (
                    <>
                      <p className="muted small">No engine analysis yet. Use the board’s engine button or press <kbd>E</kbd> to analyse the current position.</p>
                      <p className="muted small engine-note"><Icon name="info" size={14} /> Stockfish 10 runs in your browser — results are never shown to students.</p>
                    </>
                  )}
                </div>
              )}

              {effectiveTab === 'notes' && (
                <div className="notes-panel">
                  <ul className="note-list compact">
                    {(classroom.notes || []).map((note) => (
                      <li key={note.id} className="note-item">
                        <div className="note-meta"><strong>{note.author}</strong><span className="muted small">{formatTimeAgo(note.at)}</span></div>
                        <p>{note.text}</p>
                      </li>
                    ))}
                    {(classroom.notes || []).length === 0 && <li className="muted small">No notes yet.</li>}
                  </ul>
                  <form className="note-form compact" onSubmit={handleAddNote}>
                    <textarea rows="2" placeholder="Add a private coach note…" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={!noteDraft.trim()}>Save note</button>
                  </form>
                </div>
              )}
            </div>

            <div className="room-bottom-bar">
              <label className="moves-visible-switch" title={isStudent ? 'Controlled by your coach' : 'Show or hide moves for participants'}>
                <input
                  type="checkbox"
                  checked={movesVisible}
                  disabled={isStudent}
                  onChange={(event) => setMovesVisible(event.target.checked)}
                />
                <span className="moves-switch-track"><span className="moves-switch-thumb" /></span>
                <span>Moves are visible to participants</span>
              </label>
              <button type="button" className="download-pgn-btn" onClick={handleDownloadPgn}>
                Download PGN
              </button>
            </div>
          </section>
        </aside>
      </div>

      {isStudent && studentQuestion && (
        <QuestionPrompt
          key={studentQuestion.id}
          question={studentQuestion}
          onSubmit={handleAnswerSubmit}
          onDismiss={() => setStudentQuestion(null)}
        />
      )}

      {isStudent && studentExpression && (
        <ExpressionOverlay key={studentExpression.key || studentExpression.id} expression={studentExpression} onDone={() => setStudentExpression(null)} />
      )}

      {drawerOpen && !isStudent && (
        <>
          <button type="button" className="drawer-overlay" aria-label="Close drawer" onClick={() => setDrawerOpen(false)} />
          <aside className="drawer" aria-label="Load games and positions">
            <div className="drawer-head">
              <div>
                <p className="eyebrow">Classroom library</p>
                <h3>Load Games/Positions</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setDrawerOpen(false)} aria-label="Close drawer"><Icon name="close" size={18} /></button>
            </div>
            <div className="drawer-tabs" role="tablist">
              {DRAWER_TABS.map((tab) => (
                <button key={tab} type="button" role="tab" aria-selected={drawerTab === tab} className={drawerTab === tab ? 'active' : ''} onClick={() => setDrawerTab(tab)}>
                  {tab}
                </button>
              ))}
            </div>
            <ul className="drawer-list">
              {drawerItems.map((item) => {
                const isLoaded = currentPuzzle?.id === item.id
                return (
                  <li key={item.id || item.label} className={`drawer-item ${isLoaded ? 'loaded' : ''}`}>
                    <div>
                      <strong>{item.label}</strong>
                      <span className="muted small">{item.meta}</span>
                    </div>
                    <button type="button" className="btn btn-primary btn-xs" onClick={() => handleLoadPosition(item)}>
                      {isLoaded ? 'Reload on board' : 'Load on board'}
                    </button>
                  </li>
                )
              })}
              {drawerItems.length === 0 && <li className="muted small">No positions in this library tab yet.</li>}
            </ul>
            <p className="drawer-foot muted small">Positions load instantly into the live board and every student board. After loading, use the ‹ › puzzle buttons to move through the library.</p>
          </aside>
        </>
      )}
    </div>
  )
}
