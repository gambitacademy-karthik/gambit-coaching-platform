import { useMemo, useState } from 'react'
import { navigate, useData, useToast } from '../lib/store.jsx'
import { initials, LEVEL_META, LEVELS } from '../lib/data.js'
import Icon from '../components/Icons.jsx'

function defaultSchedule() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  date.setHours(17, 0, 0, 0)
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb" /></span>
    </label>
  )
}

export default function CreateClassroom() {
  const { students, createClassroom } = useData()
  const notify = useToast()
  const [title, setTitle] = useState('')
  const [selectedIds, setSelectedIds] = useState([])
  const [search, setSearch] = useState('')
  const [capacities, setCapacities] = useState({ Beginner: 15, Intermediate: 15, Advanced: 15, Master: 15 })
  const [visibility, setVisibility] = useState('public')
  const [openToAll, setOpenToAll] = useState(true)
  const [notifyByEmail, setNotifyByEmail] = useState(true)
  const [scheduled, setScheduled] = useState(false)
  const [scheduledAt, setScheduledAt] = useState(defaultSchedule)
  const [error, setError] = useState('')

  const selected = useMemo(() => students.filter((student) => selectedIds.includes(student.id)), [students, selectedIds])
  const available = useMemo(() => {
    const query = search.trim().toLowerCase()
    return students.filter((student) => {
      if (selectedIds.includes(student.id)) return false
      if (!query) return true
      return `${student.firstName} ${student.lastName} ${student.level}`.toLowerCase().includes(query)
    })
  }, [students, selectedIds, search])

  const countsByLevel = useMemo(() => {
    const counts = Object.fromEntries(LEVELS.map((level) => [level, 0]))
    selected.forEach((student) => { counts[student.level] += 1 })
    return counts
  }, [selected])

  function addStudent(studentId) {
    setSelectedIds((current) => (current.includes(studentId) ? current : [...current, studentId]))
    setError('')
  }

  function removeStudent(studentId) {
    setSelectedIds((current) => current.filter((id) => id !== studentId))
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setError('Give the classroom a title so students recognise it.')
      return
    }
    if (selected.length === 0) {
      setError('Select at least one student for the classroom.')
      return
    }
    const id = createClassroom({
      title,
      studentIds: selectedIds,
      capacities,
      visibility,
      openToAll,
      notifyByEmail,
      scheduled,
      scheduledAt,
    })
    notify(scheduled ? 'Classroom scheduled.' : 'Classroom started — opening the live room.', 'success')
    navigate(scheduled ? `/classrooms/${id}` : `/classrooms/${id}/live`)
  }

  return (
    <div className="page create-page">
      <button type="button" className="back-link" onClick={() => navigate('/')}>
        <Icon name="chevronLeft" size={16} /> Back to classrooms
      </button>

      <header className="page-head">
        <div>
          <p className="eyebrow">New classroom</p>
          <h1>Create a classroom</h1>
          <p className="page-sub">Pick students and four level sessions start together. You can add more students from the waiting room later.</p>
        </div>
      </header>

      <div className="create-grid">
        <form className="card create-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>Classroom title</span>
            <input
              type="text"
              placeholder="e.g. Sunday Tactics Lab"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={80}
            />
          </label>

          <div className="form-section">
            <div className="section-head compact">
              <h3>Students</h3>
              <span className="muted small">{selected.length} selected</span>
            </div>
            <div className="chip-box" aria-label="Selected students">
              {selected.length === 0 && <span className="muted small">No students selected yet — pick them from the list below.</span>}
              {selected.map((student) => {
                const meta = LEVEL_META[student.level]
                return (
                  <span key={student.id} className="student-chip">
                    <span className="chip-avatar" style={{ background: meta.soft, color: meta.color }}>{initials(student)}</span>
                    {student.firstName} {student.lastName}
                    <button type="button" onClick={() => removeStudent(student.id)} aria-label={`Remove ${student.firstName}`}><Icon name="close" size={13} /></button>
                  </span>
                )
              })}
            </div>
            <label className="search-input">
              <Icon name="search" size={16} />
              <input
                type="search"
                placeholder="Search students by name or level…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <div className="student-pick-list">
              {available.length === 0 && <p className="muted small">No more students match.</p>}
              {available.map((student) => {
                const meta = LEVEL_META[student.level]
                return (
                  <button key={student.id} type="button" className="student-pick-row" onClick={() => addStudent(student.id)}>
                    <span className="avatar sm" style={{ background: meta.soft, color: meta.color }}>{initials(student)}</span>
                    <span className="student-pick-name">{student.firstName} {student.lastName}</span>
                    <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{student.level}</span>
                    <Icon name="plus" size={15} />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="form-section">
            <div className="section-head compact">
              <h3>Level sessions</h3>
              <span className="muted small">All 4 run in parallel</span>
            </div>
            <div className="session-config-grid">
              {LEVELS.map((level) => {
                const meta = LEVEL_META[level]
                return (
                  <div key={level} className="session-config" style={{ borderColor: meta.color }}>
                    <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{level}</span>
                    <small className="muted">{meta.blurb}</small>
                    <div className="session-config-meta">
                      <span>{countsByLevel[level]} student{countsByLevel[level] === 1 ? '' : 's'}</span>
                      <label>
                        Cap
                        <input
                          type="number"
                          min="1"
                          max="40"
                          value={capacities[level]}
                          onChange={(event) => setCapacities((current) => ({ ...current, [level]: Math.max(1, Number(event.target.value) || 1) }))}
                        />
                      </label>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="form-section">
            <div className="section-head compact"><h3>Visibility &amp; schedule</h3></div>
            <div className="two-col">
              <label className="field">
                <span>Visibility</span>
                <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                  <option value="public">Public — show on academy board</option>
                  <option value="private">Private — invited students only</option>
                </select>
              </label>
              {scheduled && (
                <label className="field">
                  <span>Starts at</span>
                  <input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} />
                </label>
              )}
            </div>
            <div className="toggle-list">
              <Toggle checked={openToAll} onChange={setOpenToAll} label="Open to all" hint="Allow any active student to join the matching level session." />
              <Toggle checked={notifyByEmail} onChange={setNotifyByEmail} label="Notify via email" hint="Email parents and students when the classroom is created." />
              <Toggle checked={scheduled} onChange={setScheduled} label="Scheduled" hint="Start later at the chosen time instead of opening the live room now." />
            </div>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/')}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-lg">
              <Icon name="play" size={17} /> {scheduled ? 'Schedule classroom' : 'Start classroom'}
            </button>
          </div>
        </form>

        <aside className="create-aside">
          <div className="illustration-card" aria-hidden="true">
            <svg viewBox="0 0 260 180" width="100%" role="presentation">
              <rect x="20" y="24" width="220" height="120" rx="12" fill="#1e293b" stroke="#334155" strokeWidth="3" />
              <rect x="34" y="38" width="192" height="92" rx="6" fill="#0f172a" />
              <path d="M118 108V78l12-6 4 8 10 3-6 7 6 8v10h-26zm-10 14h46v8h-46z" fill="#f59e0b" opacity="0.95" />
              <path d="M64 54l8 2-4 6zM190 96l-8-2 4-6z" fill="#94a3b8" />
              <circle cx="70" cy="110" r="3" fill="#64748b" />
              <circle cx="196" cy="58" r="3" fill="#64748b" />
            </svg>
            <h3>One classroom, four levels.</h3>
            <p>Beginner, Intermediate, Advanced and Master sessions open together, each with its own board, Jitsi room and attendance list.</p>
          </div>
          <div className="card mini-summary">
            <h4>Session preview</h4>
            {LEVELS.map((level) => {
              const meta = LEVEL_META[level]
              return (
                <div key={level} className="summary-row">
                  <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{level}</span>
                  <span className="muted small">{countsByLevel[level]}/{capacities[level]} students</span>
                </div>
              )
            })}
          </div>
        </aside>
      </div>
    </div>
  )
}
