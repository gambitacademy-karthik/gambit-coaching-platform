import { useCallback, useMemo, useState } from 'react'
import { navigate, useAuth, useData, useToast } from '../lib/store.jsx'
import { downloadTextFile, formatTimeAgo, initials, LEVEL_META, LEVELS } from '../lib/data.js'
import Icon from '../components/Icons.jsx'
import ChessBoardPanel from '../components/ChessBoardPanel.jsx'
import JitsiPanel from '../components/JitsiPanel.jsx'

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
    { label: 'Italian Game — main line', meta: 'Opening · Giuoco Piano', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3' },
    { label: 'King & queen mate', meta: 'Endgame · technique', fen: '8/8/8/8/8/2k5/8/K2Q4 w - - 0 1' },
    { label: 'Rook & pawn finish', meta: 'Endgame · conversion', fen: '8/8/8/4k3/8/8/4P3/4K2R w K - 0 1' },
  ],
  PDF: [
    { label: 'Pins & discovered attacks — worksheet', meta: 'PDF · 6 pages', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
    { label: 'Back-rank mating patterns', meta: 'PDF · 4 pages', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' },
  ],
  Masterbase: [
    { label: 'Scholar’s mate trap', meta: 'Masterbase · tactics', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4' },
    { label: 'Central tension — middlegame', meta: 'Masterbase · strategy', fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8' },
  ],
  Studies: [
    { label: 'Studies / Level 1 — Tactical motifs', meta: 'Curriculum study', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3' },
    { label: 'Studies / Level 2 — Pawn structures', meta: 'Curriculum study', fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8' },
  ],
}

const SEED_CHAT = [
  { id: 'c1', author: 'Coach Karthik', role: 'coach', text: 'Welcome everyone! Today: forcing moves — pins and discovered attacks.', at: new Date(Date.now() - 9 * 60000).toISOString() },
  { id: 'c2', author: 'Ananya', role: 'student', text: 'Should we start with the worksheet puzzles?', at: new Date(Date.now() - 7 * 60000).toISOString() },
  { id: 'c3', author: 'Coach Karthik', role: 'coach', text: 'Yes — first position is on the board. Find the best move for White.', at: new Date(Date.now() - 5 * 60000).toISOString() },
]

const POLL_OPTIONS = ['Nf3', 'd4', 'Bc4', 'Qh5']
const SEED_VOTES = { Nf3: 7, d4: 5, Bc4: 3, Qh5: 2 }

export default function LiveClassroom({ classroomId }) {
  const { role, student } = useAuth()
  const { classrooms, students, waitingRoom, admitStudent, addNote } = useData()
  const notify = useToast()
  const classroom = classrooms.find((item) => item.id === classroomId)
  const isStudent = role === 'student'

  const [level, setLevel] = useState(() => (isStudent ? student?.level || 'Beginner' : 'Beginner'))
  const [locked, setLocked] = useState(false)
  const [videoStarted, setVideoStarted] = useState(false)
  const [videoSize, setVideoSize] = useState('normal')
  const [movesVisible, setMovesVisible] = useState(true)
  const [boardExpanded, setBoardExpanded] = useState(false)
  const [activeTab, setActiveTab] = useState('moves')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState('References')
  const [loadRequest, setLoadRequest] = useState(null)
  const [boardState, setBoardState] = useState({ fen: '', pgn: '', startFen: '', history: [] })
  const [chat, setChat] = useState(SEED_CHAT)
  const [chatDraft, setChatDraft] = useState('')
  const [poll, setPoll] = useState({ voted: null, votes: SEED_VOTES })
  const [noteDraft, setNoteDraft] = useState('')

  const handleBoardState = useCallback((nextState) => setBoardState(nextState), [])
  const studentById = useMemo(() => Object.fromEntries(students.map((item) => [item.id, item])), [students])

  if (!classroom || (isStudent && !classroom.attendance?.[student?.id])) {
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

  const levelMeta = LEVEL_META[level]
  const session = classroom.sessions[level]
  const levelStudents = session.studentIds.map((id) => studentById[id]).filter(Boolean)
  const attendanceRows = Object.values(classroom.attendance || {})
    .filter((row) => row.level === level && studentById[row.studentId])
    .map((row) => ({ ...row, student: studentById[row.studentId] }))
  const leaderboard = [...attendanceRows].filter((row) => row.attended).sort((a, b) => b.games - a.games || b.minutes - a.minutes)

  const movePairs = []
  for (let index = 0; index < (boardState.history?.length || 0); index += 2) {
    movePairs.push({ number: index / 2 + 1, white: boardState.history[index], black: boardState.history[index + 1] || null })
  }

  const pollTotal = Object.values(poll.votes).reduce((sum, value) => sum + value, 0) || 1
  const roomName = `GambitAcademy-${classroom.id}-${level}`.replace(/[^a-zA-Z0-9-]/g, '-')
  const visibleTabs = ROOM_TABS.filter((tab) => !isStudent || !['notes', 'engine'].includes(tab.id))
  const effectiveTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : 'moves'

  function handleExit() {
    navigate(isStudent ? '/student' : '/')
  }

  function handleToggleLock(nextLocked) {
    setLocked(nextLocked)
    notify(nextLocked ? 'Student view locked — students can no longer see or hear the video.' : 'Coach View restored — students can see and hear the video again.', nextLocked ? 'info' : 'success')
  }

  function handlePopout() {
    window.open(`https://meet.jit.si/${roomName}`, '_blank', 'noopener,noreferrer')
  }

  function handleStartVideo() {
    setVideoStarted(true)
    notify('Video call started.', 'success')
  }

  function handleTool(action) {
    if (action === 'analyze') {
      setActiveTab('engine')
      return
    }
    if (action === 'expand') {
      setBoardExpanded((value) => !value)
      return
    }
    if (action === 'drawer') {
      setDrawerOpen(true)
      return
    }
    if (action === 'reaction') {
      setChat((current) => [...current, { id: `c-${Date.now()}`, author: 'Coach', role: 'coach', text: '👏 Great work, everyone!', at: new Date().toISOString() }])
      setActiveTab('chat')
      notify('Reaction sent to the classroom chat.', 'success')
      return
    }
    if (action === 'video') {
      setVideoStarted(true)
      return
    }
    if (action === 'stop') {
      setActiveTab('moves')
    }
  }

  function handleLoadPosition(item) {
    setLoadRequest({ fen: item.fen, label: item.label, nonce: Date.now() })
    setDrawerOpen(false)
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
    const result = admitStudent(entry.studentId, level)
    if (!result) notify('No live classroom available.', 'error')
    else notify(`${target?.firstName || 'Student'} admitted to the ${level} session.`, 'success')
  }

  function handleAddNote(event) {
    event.preventDefault()
    if (!noteDraft.trim()) return
    addNote(classroom.id, noteDraft)
    setNoteDraft('')
    notify('Note saved.', 'success')
  }

  function handleDownloadPgn() {
    if (!boardState.history?.length) {
      notify('No moves to download yet.', 'info')
      return
    }
    const safeTitle = classroom.title.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'classroom'
    downloadTextFile(`${safeTitle}-${level}.pgn`, boardState.pgn, 'application/x-chess-pgn;charset=utf-8')
    notify('PGN downloaded.', 'success')
  }

  return (
    <div className="live-page classroom-page">
      <header className="classroom-topbar">
        <div className="classroom-title-wrap">
          <h1>{classroom.title}</h1>
          <span className="status-badge live"><span className="pulse-dot" /> Live</span>
        </div>
        <button type="button" className="exit-classroom-btn" onClick={handleExit}>Exit Classroom</button>
      </header>

      <div className="classroom-levelbar">
        <div className="level-tabs" role="tablist" aria-label="Level sessions">
          {LEVELS.map((item) => {
            const meta = LEVEL_META[item]
            const count = classroom.sessions[item].studentIds.length
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={level === item}
                className={`level-tab ${level === item ? 'active' : ''}`}
                style={level === item ? { borderColor: meta.color, color: meta.color, background: meta.soft } : undefined}
                onClick={() => setLevel(item)}
              >
                {item} <span className="level-count">{count}</span>
              </button>
            )
          })}
        </div>
        <span className="levelbar-note muted small">
          {isStudent ? `You are in the ${level} session` : `${levelStudents.length} student${levelStudents.length === 1 ? '' : 's'} in ${level} · ${session.durationMin} min`}
        </span>
      </div>

      <div className={`classroom-layout ${boardExpanded ? 'board-expanded' : ''}`}>
        <div className="classroom-main">
          <ChessBoardPanel
            level={level}
            loadRequest={loadRequest}
            onNotice={notify}
            onStateChange={handleBoardState}
            onTool={handleTool}
            interactive={!isStudent}
            showTools={!isStudent}
            expanded={boardExpanded}
          />
          {isStudent && (
            <p className="student-board-note"><Icon name="info" size={14} /> You are viewing your coach’s board. Use the playback buttons to review moves.</p>
          )}
        </div>

        <aside className="classroom-side">
          <section className="classroom-side-card video-card">
            <div className="video-topline">
              <div className="video-topline-btns">
                <button type="button" className="mini-outline-btn" onClick={handlePopout}>Popout</button>
                <button type="button" className="mini-outline-btn" onClick={() => setVideoSize((value) => (value === 'normal' ? 'large' : 'normal'))}>
                  {videoSize === 'normal' ? 'Size' : 'Shrink'}
                </button>
              </div>
              <button type="button" className="load-link-btn" onClick={() => setDrawerOpen(true)}>
                <Icon name="chevronLeft" size={14} /> Load Games/Positions
              </button>
            </div>

            <div className={`video-stage ${videoSize} ${videoStarted ? 'started' : ''}`}>
              {videoStarted ? (
                <JitsiPanel
                  classroomId={classroom.id}
                  level={level}
                  locked={locked}
                  onToggleLock={handleToggleLock}
                  canControl={!isStudent}
                />
              ) : (
                <div className="video-placeholder">
                  <button type="button" className="start-video-btn" onClick={handleStartVideo}>
                    <Icon name="video" size={15} /> Start video call
                  </button>
                  <p className="muted small">
                    {isStudent ? 'Your coach will start the video call when class begins.' : 'Students cannot see or hear the room until the call starts.'}
                  </p>
                </div>
              )}
            </div>
          </section>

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
                      return (
                        <li key={participant.id} className="mini-row">
                          <span className={`online-dot ${row?.attended ? 'on' : ''}`} />
                          <span className="avatar xs" style={{ background: levelMeta.soft, color: levelMeta.color }}>{initials(participant)}</span>
                          <span className="mini-name">{participant.firstName} {participant.lastName}{participant.id === student?.id ? ' (you)' : ''}</span>
                          <span className="mini-stat">{row?.attended ? 'In class' : 'Invited'}</span>
                        </li>
                      )
                    })}
                    {levelStudents.length === 0 && <li className="muted small">No students enrolled in this level yet.</li>}
                  </ul>

                  {!isStudent && (
                    <>
                      <div className="subsection-head waiting-subhead"><strong><span className="pulse-dot" /> Waiting room</strong><span className="muted small">{waitingRoom.length} queued</span></div>
                      <ul className="mini-list">
                        {waitingRoom.map((entry) => {
                          const target = studentById[entry.studentId]
                          if (!target) return null
                          return (
                            <li key={entry.studentId} className="mini-row">
                              <span className="avatar xs" style={{ background: levelMeta.soft, color: levelMeta.color }}>{initials(target)}</span>
                              <span className="mini-name">{target.firstName} {target.lastName}</span>
                              <span className="level-pill xs">{entry.preferredLevel}</span>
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
                  <div className="engine-eval">
                    <div className="engine-bar"><span style={{ width: '58%' }} /></div>
                    <div className="engine-eval-meta"><strong>+0.6</strong><span>White slightly better</span></div>
                  </div>
                  <ol className="engine-lines">
                    <li><span>1</span> Nf3 d5 2. d4 Nf6 3. c4 e6 <em>+0.4</em></li>
                    <li><span>2</span> d4 exd4 3. Nxd4 Nf6 <em>+0.5</em></li>
                    <li><span>3</span> Bc4 Nf6 2. d3 Bc5 <em>+0.6</em></li>
                  </ol>
                  <p className="muted small engine-note"><Icon name="info" size={14} /> Demo evaluation shown. Connect the Stockfish service for live depth-20 analysis.</p>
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

      {drawerOpen && (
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
              {DRAWER_ITEMS[drawerTab].map((item) => (
                <li key={item.label} className="drawer-item">
                  <div>
                    <strong>{item.label}</strong>
                    <span className="muted small">{item.meta}</span>
                  </div>
                  <button type="button" className="btn btn-primary btn-xs" onClick={() => handleLoadPosition(item)}>Load on board</button>
                </li>
              ))}
            </ul>
            <p className="drawer-foot muted small">Positions load instantly into the live board. PDFs and studies are demo references for now — wire them to your storage bucket next.</p>
          </aside>
        </>
      )}
    </div>
  )
}
