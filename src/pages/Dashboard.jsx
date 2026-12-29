import { useMemo, useState } from 'react'
import { navigate, useAuth, useData, useToast } from '../lib/store.jsx'
import {
  attendedCount,
  classroomDate,
  enrolledStudentIds,
  formatDate,
  formatDuration,
  formatTimeAgo,
  initials,
  LEVEL_META,
  LEVELS,
} from '../lib/data.js'
import Icon from '../components/Icons.jsx'

const RANGE_OPTIONS = [
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '30d', label: 'Last 30 days', days: 30 },
  { id: '90d', label: 'Last 90 days', days: 90 },
  { id: 'all', label: 'All time', days: null },
]

function inRange(classroom, rangeId) {
  const option = RANGE_OPTIONS.find((item) => item.id === rangeId)
  if (!option?.days) return true
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - option.days)
  cutoff.setHours(0, 0, 0, 0)
  return new Date(classroomDate(classroom)).getTime() >= cutoff.getTime()
}

export default function Dashboard() {
  const { coach } = useAuth()
  const { classrooms, students, waitingRoom, admitStudent, dismissWaiting } = useData()
  const notify = useToast()
  const [range, setRange] = useState('30d')
  const [coachFilter, setCoachFilter] = useState('self')

  const studentById = useMemo(() => Object.fromEntries(students.map((student) => [student.id, student])), [students])
  const filtered = useMemo(() => classrooms.filter((classroom) => inRange(classroom, range)), [classrooms, range])

  const kpis = useMemo(() => {
    const totalMinutes = filtered.reduce((sum, classroom) => {
      const minutes = Object.values(classroom.attendance || {}).reduce((inner, row) => inner + (row.minutes || 0), 0)
      return sum + minutes
    }, 0)
    const activeStudentIds = new Set()
    filtered.forEach((classroom) => {
      Object.values(classroom.attendance || {}).forEach((row) => {
        if (row.attended) activeStudentIds.add(row.studentId)
      })
    })
    const totalGames = filtered.reduce((sum, classroom) => {
      return sum + Object.values(classroom.attendance || {}).reduce((inner, row) => inner + (row.games || 0), 0)
    }, 0)
    return { totalClasses: filtered.length, totalMinutes, activeStudents: activeStudentIds.size, totalGames }
  }, [filtered])

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (a.status === 'live' && b.status !== 'live') return -1
      if (b.status === 'live' && a.status !== 'live') return 1
      return new Date(classroomDate(b)).getTime() - new Date(classroomDate(a)).getTime()
    })
  }, [filtered])

  function handleAdmit(entry) {
    const student = studentById[entry.studentId]
    const result = admitStudent(entry.studentId, entry.preferredLevel)
    if (!result) {
      notify('No live classroom is open. Create a classroom first.', 'error')
      return
    }
    notify(`${student?.firstName || 'Student'} admitted to the ${result.level} session of “${result.classroomTitle}”.`, 'success')
  }

  function handleDismiss(entry) {
    const student = studentById[entry.studentId]
    dismissWaiting(entry.studentId)
    notify(`${student?.firstName || 'Student'} removed from the waiting room.`, 'info')
  }

  return (
    <div className="page dashboard-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Academy dashboard</p>
          <h1>Classrooms</h1>
          <p className="page-sub">Welcome back, {coach?.name || 'Coach'}. Your waiting room and classroom history are below.</p>
        </div>
        <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate('/classrooms/new')}>
          <Icon name="plus" size={18} /> Create classroom
        </button>
      </header>

      <div className="filter-row">
        <div className="seg-control" role="group" aria-label="Classroom owner">
          <button type="button" className={coachFilter === 'self' ? 'active' : ''} onClick={() => setCoachFilter('self')}>Self</button>
          <button type="button" className={coachFilter === 'all' ? 'active' : ''} onClick={() => setCoachFilter('all')}>All coaches</button>
        </div>
        <label className="select-wrap">
          <Icon name="calendar" size={16} />
          <select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Date range">
            {RANGE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>{option.label}</option>
            ))}
          </select>
        </label>
        <span className="filter-note"><Icon name="clock" size={14} /> Showing {filtered.length} of {classrooms.length} classrooms</span>
      </div>

      <section className="kpi-grid" aria-label="Summary">
        <article className="kpi-card amber">
          <div className="kpi-icon"><Icon name="calendar" size={20} /></div>
          <div>
            <p>Total classes</p>
            <strong>{kpis.totalClasses}</strong>
            <span>{RANGE_OPTIONS.find((option) => option.id === range)?.label}</span>
          </div>
        </article>
        <article className="kpi-card blue">
          <div className="kpi-icon"><Icon name="clock" size={20} /></div>
          <div>
            <p>Total duration</p>
            <strong>{formatDuration(kpis.totalMinutes)}</strong>
            <span>Across attended sessions</span>
          </div>
        </article>
        <article className="kpi-card green">
          <div className="kpi-icon"><Icon name="users" size={20} /></div>
          <div>
            <p>Total active students</p>
            <strong>{kpis.activeStudents}</strong>
            <span>{kpis.totalGames} games played</span>
          </div>
        </article>
      </section>

      <section className="panel waiting-panel" aria-label="Student waiting room">
        <div className="panel-head">
          <div>
            <h2><span className="pulse-dot" /> Waiting room</h2>
            <p className="page-sub">Students online and queued to join your live classroom.</p>
          </div>
          <span className="badge badge-soft">{waitingRoom.length} waiting</span>
        </div>

        {waitingRoom.length === 0 ? (
          <div className="empty-state">
            <Icon name="users" size={26} />
            <strong>No students waiting right now</strong>
            <p>When students come online to join a class, they will appear here in queue order.</p>
          </div>
        ) : (
          <ul className="waiting-list">
            {waitingRoom.map((entry) => {
              const student = studentById[entry.studentId]
              const level = entry.preferredLevel || student?.level || LEVELS[0]
              const meta = LEVEL_META[level] || {}
              const displayName = student ? `${student.firstName} ${student.lastName}` : entry.name || entry.studentId
              return (
                <li key={entry.studentId} className="waiting-row">
                  <span className="avatar" style={{ background: meta.soft, color: meta.color }}>{initials(student || { firstName: entry.name || 'Student', lastName: '' })}</span>
                  <div className="waiting-info">
                    <strong>{displayName}</strong>
                    <span className="muted small">Waiting {formatTimeAgo(entry.since)} · asked to join the live class</span>
                  </div>
                  <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{level}</span>
                  <div className="waiting-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleAdmit(entry)}>
                      <Icon name="play" size={14} /> Admit to class
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDismiss(entry)} title="Remove from waiting room" aria-label={`Dismiss ${student.firstName}`}>
                      <Icon name="close" size={15} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="class-list-section" aria-label="Classrooms">
        <div className="section-head">
          <h2>{range === 'all' ? 'All classrooms' : 'Recent classrooms'}</h2>
          <span className="muted small">{sorted.length} shown</span>
        </div>

        {sorted.length === 0 ? (
          <div className="empty-state card">
            <Icon name="calendar" size={26} />
            <strong>No classrooms in this range</strong>
            <p>Try a wider date range or create a new classroom.</p>
          </div>
        ) : (
          <div className="class-grid">
            {sorted.map((classroom) => {
              const enrolled = enrolledStudentIds(classroom)
              const attended = attendedCount(classroom)
              const isLive = classroom.status === 'live'
              return (
                <article key={classroom.id} className={`class-card ${isLive ? 'live' : ''}`}>
                  <div className="class-card-top">
                    <span className={`status-badge ${isLive ? 'live' : classroom.status}`}>
                      {isLive ? <><span className="pulse-dot" /> Live now</> : classroom.status === 'scheduled' ? 'Scheduled' : 'Completed'}
                    </span>
                    <span className="class-duration"><Icon name="clock" size={14} /> {formatDuration(classroom.durationMin)}</span>
                  </div>
                  <h3>{classroom.title}</h3>
                  <p className="class-date"><Icon name="calendar" size={14} /> {formatDate(classroomDate(classroom))}</p>

                  <div className="level-chip-row">
                    {LEVELS.map((level) => {
                      const session = classroom.sessions?.[level]
                      if (!session) return null
                      const meta = LEVEL_META[level]
                      const count = session.studentIds.length
                      return (
                        <span key={level} className="level-mini" style={{ background: meta.soft, color: meta.color }} title={`${level}: ${count} enrolled`}>
                          {level.replace('Classroom-', 'C')} · {count}
                        </span>
                      )
                    })}
                  </div>

                  <div className="class-card-foot">
                    <span className="muted small"><Icon name="users" size={14} /> {attended}/{enrolled.length} attended</span>
                    <div className="class-card-actions">
                      {isLive && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/classrooms/${classroom.id}/live`)}>
                          <Icon name="play" size={14} /> Open live room
                        </button>
                      )}
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(`/classrooms/${classroom.id}`)}>
                        Show details
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
