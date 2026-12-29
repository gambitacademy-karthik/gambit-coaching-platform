import { useMemo, useState } from 'react'
import { navigate, useData, useToast } from '../lib/store.jsx'
import {
  attendedCount,
  classroomDate,
  enrolledStudentIds,
  formatDateTime,
  formatDuration,
  formatTimeAgo,
  initials,
  LEVEL_META,
  LEVELS,
} from '../lib/data.js'
import Icon from '../components/Icons.jsx'

const TABS = [
  { id: 'students', label: 'Students', icon: 'users' },
  { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { id: 'materials', label: 'Classroom Materials', icon: 'folder' },
  { id: 'notes', label: 'Notes', icon: 'notes' },
]

export default function ClassroomDetails({ classroomId }) {
  const { classrooms, students, addNote, addMaterial, reassignStudent } = useData()
  const notify = useToast()
  const classroom = classrooms.find((item) => item.id === classroomId)
  const [tab, setTab] = useState('students')
  const [levelFilter, setLevelFilter] = useState('All')
  const [noteDraft, setNoteDraft] = useState('')
  const [material, setMaterial] = useState({ kind: 'PGN', title: '', detail: '' })

  const studentById = useMemo(() => Object.fromEntries(students.map((student) => [student.id, student])), [students])

  const rows = useMemo(() => {
    if (!classroom) return []
    return Object.values(classroom.attendance || {})
      .map((row) => ({ ...row, student: studentById[row.studentId] }))
      .filter((row) => row.student)
      .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.student.firstName.localeCompare(b.student.firstName))
  }, [classroom, studentById])

  const filteredRows = useMemo(() => (levelFilter === 'All' ? rows : rows.filter((row) => row.level === levelFilter)), [rows, levelFilter])
  const leaderboard = useMemo(() => [...rows].filter((row) => row.attended).sort((a, b) => b.games - a.games || b.minutes - a.minutes), [rows])

  if (!classroom) {
    return (
      <div className="page">
        <button type="button" className="back-link" onClick={() => navigate('/')}>
          <Icon name="chevronLeft" size={16} /> Back to classrooms
        </button>
        <div className="empty-state card">
          <Icon name="calendar" size={26} />
          <strong>Classroom not found</strong>
          <p>It may have been removed from the demo data.</p>
        </div>
      </div>
    )
  }

  const enrolled = enrolledStudentIds(classroom)
  const attended = attendedCount(classroom)
  const isLive = classroom.status === 'live'
  const availableLevels = LEVELS.filter((level) => classroom.sessions?.[level])

  function handleReassign(row, nextLevel) {
    if (nextLevel === row.level) return
    if (reassignStudent(classroom.id, row.studentId, nextLevel)) {
      notify(`${row.student.firstName} ${row.student.lastName} moved to ${nextLevel}.`, 'success')
    } else {
      notify('That classroom group is not part of this classroom.', 'error')
    }
  }

  function submitNote(event) {
    event.preventDefault()
    if (!noteDraft.trim()) return
    addNote(classroom.id, noteDraft)
    setNoteDraft('')
    notify('Note added to the classroom.', 'success')
  }

  function submitMaterial(event) {
    event.preventDefault()
    if (!material.title.trim()) return
    addMaterial(classroom.id, material)
    setMaterial({ kind: 'PGN', title: '', detail: '' })
    notify('Material added.', 'success')
  }

  return (
    <div className="page details-page">
      <button type="button" className="back-link" onClick={() => navigate('/')}>
        <Icon name="chevronLeft" size={16} /> Back to classrooms
      </button>

      <header className="details-head card">
        <div className="details-head-main">
          <div className="details-title-row">
            <h1>{classroom.title}</h1>
            <span className={`status-badge ${isLive ? 'live' : classroom.status}`}>
              {isLive ? <><span className="pulse-dot" /> Live now</> : classroom.status === 'scheduled' ? 'Scheduled' : 'Completed'}
            </span>
          </div>
          <p className="muted"><Icon name="calendar" size={14} /> {formatDateTime(classroomDate(classroom))} · <Icon name="clock" size={14} /> {formatDuration(classroom.durationMin)}</p>
          <div className="badge-row">
            <span className="badge badge-success">{attended} attended</span>
            <span className="badge badge-soft">{enrolled.length} enrolled</span>
            {classroom.notifyByEmail && <span className="badge badge-soft">Parents notified</span>}
            {classroom.openToAll && <span className="badge badge-soft">Open to all</span>}
          </div>
        </div>
        {isLive && (
          <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate(`/classrooms/${classroom.id}/live`)}>
            <Icon name="play" size={17} /> Open live classroom
          </button>
        )}
      </header>

      <section className="session-overview-grid" aria-label="Classroom sessions">
        {LEVELS.map((level) => {
          const session = classroom.sessions?.[level]
          if (!session) return null
          const meta = LEVEL_META[level]
          const levelRows = rows.filter((row) => row.level === level)
          const levelAttended = levelRows.filter((row) => row.attended).length
          return (
            <article key={level} className="session-card" style={{ borderTopColor: meta.color }}>
              <div className="session-card-head">
                <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{level}</span>
                <span className="muted small">{levelAttended}/{levelRows.length} attended</span>
              </div>
              <strong>{session.durationMin} min</strong>
              <small className="muted">{session.studentIds.length} enrolled · capacity {session.capacity}</small>
            </article>
          )
        })}
      </section>

      <div className="tabs" role="tablist" aria-label="Classroom sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'active' : ''}
            onClick={() => setTab(item.id)}
          >
            <Icon name={item.icon} size={16} /> {item.label}
          </button>
        ))}
      </div>

      {tab === 'students' && (
        <section className="card table-card" role="tabpanel">
          <div className="table-toolbar">
            <h3>Attended students</h3>
            <label className="select-wrap sm">
              <select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label="Filter by classroom">
                <option value="All">All classrooms</option>
                {availableLevels.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Student</th><th>Classroom</th><th>Attendance</th><th>Time</th><th>Games</th></tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const meta = LEVEL_META[row.level]
                  return (
                    <tr key={row.studentId}>
                      <td>
                        <span className="person-cell">
                          <span className="avatar sm" style={{ background: meta.soft, color: meta.color }}>{initials(row.student)}</span>
                          {row.student.firstName} {row.student.lastName}
                        </span>
                      </td>
                      <td>
                        {availableLevels.length > 1 ? (
                          <select
                            className="level-reassign"
                            style={{ background: meta.soft, color: meta.color }}
                            aria-label={`Classroom for ${row.student.firstName} ${row.student.lastName}`}
                            title="Move this student to another classroom"
                            value={row.level}
                            onChange={(event) => handleReassign(row, event.target.value)}
                          >
                            {availableLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                          </select>
                        ) : (
                          <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{row.level}</span>
                        )}
                      </td>
                      <td><span className={`status-pill ${row.attended ? 'yes' : 'no'}`}>{row.attended ? 'Attended' : 'Absent'}</span></td>
                      <td>{formatDuration(row.minutes)}</td>
                      <td>{row.games}</td>
                    </tr>
                  )
                })}
                {filteredRows.length === 0 && (
                  <tr><td colSpan="5" className="table-empty">No students in this session yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'leaderboard' && (
        <section className="card table-card" role="tabpanel">
          <div className="table-toolbar"><h3>Leaderboard</h3><span className="muted small">Ranked by games played, then time</span></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>#</th><th>Student</th><th>Classroom</th><th>Games</th><th>Time</th></tr></thead>
              <tbody>
                {leaderboard.slice(0, 10).map((row, index) => {
                  const meta = LEVEL_META[row.level]
                  return (
                    <tr key={row.studentId}>
                      <td><span className={`rank rank-${index + 1}`}>{index + 1}</span></td>
                      <td>
                        <span className="person-cell">
                          <span className="avatar sm" style={{ background: meta.soft, color: meta.color }}>{initials(row.student)}</span>
                          {row.student.firstName} {row.student.lastName}
                        </span>
                      </td>
                      <td><span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{row.level}</span></td>
                      <td><strong>{row.games}</strong></td>
                      <td>{formatDuration(row.minutes)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'materials' && (
        <section className="card tab-panel" role="tabpanel">
          <div className="section-head"><h3>Classroom materials</h3><span className="muted small">{(classroom.materials || []).length} items</span></div>
          <div className="material-list">
            {(classroom.materials || []).length === 0 && <p className="muted small">No materials yet. Add a PGN, PDF, study or link below.</p>}
            {(classroom.materials || []).map((item) => (
              <article key={item.id} className="material-item">
                <span className="material-kind">{item.kind}</span>
                <div><strong>{item.title}</strong><p className="muted small">{item.detail}</p></div>
              </article>
            ))}
          </div>
          <form className="inline-form" onSubmit={submitMaterial}>
            <select value={material.kind} onChange={(event) => setMaterial((current) => ({ ...current, kind: event.target.value }))} aria-label="Material type">
              <option>PGN</option><option>PDF</option><option>Study</option><option>Link</option>
            </select>
            <input type="text" placeholder="Title" value={material.title} onChange={(event) => setMaterial((current) => ({ ...current, title: event.target.value }))} />
            <input type="text" placeholder="Short description" value={material.detail} onChange={(event) => setMaterial((current) => ({ ...current, detail: event.target.value }))} />
            <button type="submit" className="btn btn-primary btn-sm"><Icon name="plus" size={15} /> Add</button>
          </form>
        </section>
      )}

      {tab === 'notes' && (
        <section className="card tab-panel" role="tabpanel">
          <div className="section-head"><h3>Coach notes</h3><span className="muted small">Visible to coaches only</span></div>
          <form className="note-form" onSubmit={submitNote}>
            <textarea rows="3" placeholder="Write a note about this classroom…" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!noteDraft.trim()}><Icon name="send" size={14} /> Add note</button>
          </form>
          <ul className="note-list">
            {(classroom.notes || []).map((note) => (
              <li key={note.id} className="note-item">
                <div className="note-meta"><strong>{note.author}</strong><span className="muted small">{formatTimeAgo(note.at)}</span></div>
                <p>{note.text}</p>
              </li>
            ))}
            {(classroom.notes || []).length === 0 && <li className="muted small">No notes yet.</li>}
          </ul>
        </section>
      )}
    </div>
  )
}
