import { useCallback, useMemo, useState } from 'react'
import { navigate, useData, useToast } from '../lib/store.jsx'
import { formatTimeAgo, initials, LEVEL_META, LEVELS } from '../lib/data.js'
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
  const { classrooms, students, waitingRoom, admitStudent, addNote } = useData()
  const notify = useToast()
  const classroom = classrooms.find((item) => item.id === classroomId)

  const [level, setLevel] = useState('Beginner')
  const [locked, setLocked] = useState(false)
  const [activeTab, setActiveTab] = useState('moves')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState('References')
  const [loadRequest, setLoadRequest] = useState(null)
  const [moves, setMoves] = useState([])
  const [chat, setChat] = useState(SEED_CHAT)
  const [chatDraft, setChatDraft] = useState('')
  const [poll, setPoll] = useState({ voted: null, votes: SEED_VOTES })
  const [noteDraft, setNoteDraft] = useState('')

  const handleHistory = useCallback((nextMoves) => setMoves(nextMoves), [])
  const studentById = useMemo(() => Object.fromEntries(students.map((student) => [student.id, student])), [students])

  if (!classroom) {
    return (
      <div className="page">
        <button type="button" className="back-link" onClick={() => navigate('/')}>
          <Icon name="chevronLeft" size={16} /> Back to classrooms
        </button>
        <div className="empty-state card">
          <Icon name="calendar" size={26} />
          <strong>Live classroom not found</strong>
          <p>Return to the dashboard and pick a classroom.</p>
        </div>
      </div>
    )
  }

  const levelMeta = LEVEL_META[level]
  const session = classroom.sessions[level]
  const levelStudentIds = session.studentIds
  const levelStudents = levelStudentIds.map((id) => studentById[id]).filter(Boolean)

  const attendanceRows = Object.values(classroom.attendance || {})
    .filter((row) => row.level === level && studentById[row.studentId])
    .map((row) => ({ ...row, student: studentById[row.studentId] }))

  const leaderboard = [...attendanceRows].filter((row) => row.attended).sort((a, b) => b.games - a.games || b.minutes - a.minutes)

  const movePairs = []
  for (let index = 0; index < moves.length; index += 2) {
    movePairs.push({ number: index / 2 + 1, white: moves[index], black: moves[index + 1] || null })
  }

  const pollTotal = Object.values(poll.votes).reduce((sum, value) => sum + value, 0) || 1

  function handleToggleLock(nextLocked) {
    setLocked(nextLocked)
    notify(nextLocked ? 'Student view locked — students can no longer see or hear the video.' : 'Coach View restored — students can see and hear the video again.', nextLocked ? 'info' : 'success')
  }

  function handleLoadPosition(item) {
    setLoadRequest({ fen: item.fen, label: item.label, nonce: Date.now() })
    setDrawerOpen(false)
  }

  function handleSendChat(event) {
    event.preventDefault()
    const text = chatDraft.trim()
    if (!text) return
    setChat((current) => [...current, { id: `c-${Date.now()}`, author: 'Coach', role: 'coach', text, at: new Date().toISOString() }])
    setChatDraft('')
  }

  function handleVote(option) {
    if (poll.voted) return
    setPoll((current) => ({ voted: option, votes: { ...current.votes, [option]: (current.votes[option] || 0) + 1 } }))
    notify(`Response recorded: ${option}`, 'success')
  }

  function handleAdmit(entry) {
    const student = studentById[entry.studentId]
    const result = admitStudent(entry.studentId, level)
    if (!result) notify('No live classroom available.', 'error')
    else notify(`${student?.firstName || 'Student'} admitted to the ${level} session.`, 'success')
  }

  function handleAddNote(event) {
    event.preventDefault()
    if (!noteDraft.trim()) return
    addNote(classroom.id, noteDraft)
    setNoteDraft('')
    notify('Note saved.', 'success')
  }

  return (
    <div className="live-page">
      <header className="live-topbar">
        <div className="live-topbar-left">
          <button type="button" className="back-link light" onClick={() => navigate(`/classrooms/${classroom.id}`)}>
            <Icon name="chevronLeft" size={16} /> Classroom details
          </button>
          <div className="live-title">
            <h1>{classroom.title}</h1>
            <span className="status-badge live"><span className="pulse-dot" /> Live classroom</span>
          </div>
        </div>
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
        <div className="live-topbar-actions">
          <button type="button" className="btn btn-ghost-dark btn-sm" onClick={() => setDrawerOpen(true)}>
            <Icon name="folder" size={15} /> Load games / positions
          </button>
          <button type="button" className="btn btn-outline-light btn-sm" onClick={() => navigate('/')}>
            Exit room
          </button>
        </div>
      </header>

      <div className="live-layout">
        <div className="live-main">
          <ChessBoardPanel
            level={level}
            loadRequest={loadRequest}
            onNotice={notify}
            onHistoryChange={handleHistory}
          />
        </div>

        <div className="live-side">
          <JitsiPanel classroomId={classroom.id} level={level} locked={locked} onToggleLock={handleToggleLock} />

          <section className="room-tabs-panel" aria-label="Classroom tools">
            <div className="room-tabs" role="tablist">
              {ROOM_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={activeTab === tab.id ? 'active' : ''}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon name={tab.icon} size={15} /> <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="room-tab-body">
              {activeTab === 'moves' && (
                <div className="moves-panel">
                  {movePairs.length === 0 ? (
                    <p className="muted small">No moves yet. Click a piece on the board to start playing.</p>
                  ) : (
                    <ol className="move-list">
                      {movePairs.map((pair) => (
                        <li key={pair.number}>
                          <span className="move-num">{pair.number}.</span>
                          <span className={`move-san ${pair.white === moves[moves.length - 1] ? 'latest' : ''}`}>{pair.white.san}</span>
                          <span className={`move-san ${pair.black && pair.black === moves[moves.length - 1] ? 'latest' : ''}`}>{pair.black?.san || ''}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {activeTab === 'chat' && (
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
                    <button type="submit" className="btn btn-primary btn-sm" aria-label="Send message"><Icon name="send" size={15} /></button>
                  </form>
                </div>
              )}

              {activeTab === 'leaderboard' && (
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

              {activeTab === 'participants' && (
                <div className="participants-panel">
                  <div className="subsection-head"><strong>{level} participants</strong><span className="muted small">{levelStudents.length} enrolled</span></div>
                  <ul className="mini-list">
                    {levelStudents.map((student) => {
                      const row = classroom.attendance?.[student.id]
                      return (
                        <li key={student.id} className="mini-row">
                          <span className={`online-dot ${row?.attended ? 'on' : ''}`} />
                          <span className="avatar xs" style={{ background: levelMeta.soft, color: levelMeta.color }}>{initials(student)}</span>
                          <span className="mini-name">{student.firstName} {student.lastName}</span>
                          <span className="mini-stat">{row?.attended ? 'In class' : 'Invited'}</span>
                        </li>
                      )
                    })}
                    {levelStudents.length === 0 && <li className="muted small">No students enrolled in this level yet.</li>}
                  </ul>

                  <div className="subsection-head waiting-subhead"><strong><span className="pulse-dot" /> Waiting room</strong><span className="muted small">{waitingRoom.length} queued</span></div>
                  <ul className="mini-list">
                    {waitingRoom.map((entry) => {
                      const student = studentById[entry.studentId]
                      if (!student) return null
                      return (
                        <li key={entry.studentId} className="mini-row">
                          <span className="avatar xs" style={{ background: levelMeta.soft, color: levelMeta.color }}>{initials(student)}</span>
                          <span className="mini-name">{student.firstName} {student.lastName}</span>
                          <span className="level-pill xs">{entry.preferredLevel}</span>
                          <button type="button" className="btn btn-primary btn-xs" onClick={() => handleAdmit(entry)}>Admit</button>
                        </li>
                      )
                    })}
                    {waitingRoom.length === 0 && <li className="muted small">Waiting room is empty.</li>}
                  </ul>
                </div>
              )}

              {activeTab === 'response' && (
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

              {activeTab === 'engine' && (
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

              {activeTab === 'notes' && (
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
          </section>
        </div>
      </div>

      {drawerOpen && (
        <>
          <button type="button" className="drawer-overlay" aria-label="Close drawer" onClick={() => setDrawerOpen(false)} />
          <aside className="drawer" aria-label="Load games and positions">
            <div className="drawer-head">
              <div>
                <p className="eyebrow">Classroom library</p>
                <h3>Load games &amp; positions</h3>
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
