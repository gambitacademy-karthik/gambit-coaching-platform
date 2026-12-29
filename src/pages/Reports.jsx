import { useMemo, useState } from 'react'
import { useAuth, useData, useToast } from '../lib/store.jsx'
import {
  buildCsv,
  classroomDate,
  downloadTextFile,
  formatDate,
  formatDuration,
  formatHours,
  initials,
  LEVEL_META,
  LEVELS,
} from '../lib/data.js'
import Icon from '../components/Icons.jsx'

const RANGE_OPTIONS = ['This month', 'Last month', 'Last 30 days', 'Last 90 days', 'All time']

function getBounds(range) {
  const now = new Date()
  if (range === 'All time') return { start: null, end: null, label: 'All recorded classes' }
  if (range === 'This month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    return { start, end: now, label: start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) }
  }
  if (range === 'Last month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const end = new Date(now.getFullYear(), now.getMonth(), 1)
    return { start, end, label: start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) }
  }
  const days = range === 'Last 30 days' ? 30 : 90
  const start = new Date(now)
  start.setDate(start.getDate() - days)
  start.setHours(0, 0, 0, 0)
  return { start, end: now, label: `Last ${days} days` }
}

function monthKey(value) {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key) {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}

export default function Reports() {
  const { classrooms, students } = useData()
  const { role, student: currentStudent } = useAuth()
  const notify = useToast()
  const isStudent = role === 'student'
  const [range, setRange] = useState('Last 30 days')
  const [levelFilter, setLevelFilter] = useState('All')
  const [query, setQuery] = useState('')

  const bounds = useMemo(() => getBounds(range), [range])
  const generatedOn = useMemo(() => formatDate(new Date()), [])

  const classroomsInRange = useMemo(() => {
    return classrooms.filter((classroom) => {
      const date = new Date(classroomDate(classroom))
      if (bounds.start && date < bounds.start) return false
      if (bounds.end && date >= bounds.end) return false
      return true
    })
  }, [classrooms, bounds])

  const perStudent = useMemo(() => {
    const stats = new Map()
    students.forEach((student) => stats.set(student.id, { student, assigned: 0, attended: 0, minutes: 0, games: 0 }))
    classroomsInRange.forEach((classroom) => {
      Object.values(classroom.attendance || {}).forEach((row) => {
        const entry = stats.get(row.studentId)
        if (!entry) return
        entry.assigned += 1
        if (row.attended) {
          entry.attended += 1
          entry.minutes += row.minutes || 0
          entry.games += row.games || 0
        }
      })
    })
    return [...stats.values()]
      .filter((entry) => entry.assigned > 0 && (!isStudent || entry.student.id === currentStudent?.id))
      .map((entry) => ({ ...entry, attendancePct: entry.assigned ? Math.round((entry.attended / entry.assigned) * 100) : 0 }))
      .sort((a, b) => b.minutes - a.minutes || a.student.firstName.localeCompare(b.student.firstName))
  }, [classroomsInRange, students, isStudent, currentStudent])

  const queryLower = query.trim().toLowerCase()
  const visibleRows = perStudent.filter((entry) => {
    if (levelFilter !== 'All' && entry.student.level !== levelFilter) return false
    if (!queryLower) return true
    return `${entry.student.firstName} ${entry.student.lastName} ${entry.student.parentName}`.toLowerCase().includes(queryLower)
  })

  const kpis = useMemo(() => {
    const totalMinutes = perStudent.reduce((sum, entry) => sum + entry.minutes, 0)
    const totalGames = perStudent.reduce((sum, entry) => sum + entry.games, 0)
    const tracked = perStudent.filter((entry) => entry.assigned > 0)
    const avgAttendance = tracked.length ? Math.round(tracked.reduce((sum, entry) => sum + entry.attendancePct, 0) / tracked.length) : 0
    return { totalMinutes, totalGames, avgAttendance, tracked: tracked.length, sessions: classroomsInRange.length }
  }, [perStudent, classroomsInRange])

  const monthly = useMemo(() => {
    const map = new Map()
    classroomsInRange.forEach((classroom) => {
      const key = monthKey(classroomDate(classroom))
      const entry = map.get(key) || { key, sessions: 0, minutes: 0, games: 0 }
      entry.sessions += 1
      Object.values(classroom.attendance || {}).forEach((row) => {
        if (!row.attended) return
        entry.minutes += row.minutes || 0
        entry.games += row.games || 0
      })
      map.set(key, entry)
    })
    const sorted = [...map.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-6)
    const max = Math.max(1, ...sorted.map((entry) => entry.minutes))
    return sorted.map((entry) => ({ ...entry, barPct: Math.round((entry.minutes / max) * 100) }))
  }, [classroomsInRange])

  function handleExport() {
    const rows = [
      ['Student', 'Level', 'Parent', 'Parent phone', 'Classes attended', 'Classes assigned', 'Attendance %', 'Hours', 'Games'],
      ...visibleRows.map((entry) => [
        `${entry.student.firstName} ${entry.student.lastName}`,
        entry.student.level,
        entry.student.parentName,
        entry.student.parentPhone,
        entry.attended,
        entry.assigned,
        entry.attendancePct,
        (entry.minutes / 60).toFixed(1),
        entry.games,
      ]),
    ]
    downloadTextFile(`gambit-attendance-${range.toLowerCase().replace(/\s+/g, '-')}.csv`, buildCsv(rows))
    notify('Report exported as CSV.', 'success')
  }

  return (
    <div className="page reports-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">{isStudent ? 'My progress' : 'Reports · parent reference'}</p>
          <h1>{isStudent ? 'My attendance & games' : 'Attendance & games report'}</h1>
          <p className="page-sub">
            {isStudent
              ? 'Your coaching hours, games played and attendance for the selected period.'
              : 'How many hours and games each student completed in the selected period — ready to share with parents.'}
          </p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-outline" onClick={() => window.print()}><Icon name="print" size={16} /> Print report</button>
          <button type="button" className="btn btn-primary" onClick={handleExport}><Icon name="download" size={16} /> Export CSV</button>
        </div>
      </header>

      <div className="filter-row card filter-card">
        <label className="select-wrap">
          <Icon name="calendar" size={16} />
          <select value={range} onChange={(event) => setRange(event.target.value)} aria-label="Report period">
            {RANGE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
        <label className="select-wrap">
          <Icon name="users" size={16} />
          <select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label="Filter by classroom">
            <option value="All">All classrooms</option>
            {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <label className="search-input grow">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Search student or parent…" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <span className="filter-note"><Icon name="info" size={14} /> {bounds.label}</span>
      </div>

      <section className="kpi-grid four" aria-label="Report summary">
        <article className="kpi-card amber"><div className="kpi-icon"><Icon name="clock" size={20} /></div><div><p>Coaching hours</p><strong>{formatHours(kpis.totalMinutes)}</strong><span>{kpis.sessions} sessions</span></div></article>
        <article className="kpi-card blue"><div className="kpi-icon"><Icon name="trophy" size={20} /></div><div><p>Games played</p><strong>{kpis.totalGames}</strong><span>Across all classrooms</span></div></article>
        <article className="kpi-card green"><div className="kpi-icon"><Icon name="check" size={20} /></div><div><p>Avg attendance</p><strong>{kpis.avgAttendance}%</strong><span>Of assigned classes</span></div></article>
        <article className="kpi-card violet"><div className="kpi-icon"><Icon name="users" size={20} /></div><div><p>Students tracked</p><strong>{kpis.tracked}</strong><span>With classes in period</span></div></article>
      </section>

      <div className="report-grid">
        <section className="card table-card" aria-label="Student report">
          <div className="table-toolbar">
            <h3>Per-student breakdown</h3>
            <span className="muted small">{visibleRows.length} students</span>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Student</th><th>Classroom</th><th>Classes</th><th>Hours</th><th>Games</th><th>Attendance</th></tr>
              </thead>
              <tbody>
                {visibleRows.map((entry) => {
                  const meta = LEVEL_META[entry.student.level]
                  return (
                    <tr key={entry.student.id}>
                      <td>
                        <span className="person-cell">
                          <span className="avatar sm" style={{ background: meta.soft, color: meta.color }}>{initials(entry.student)}</span>
                          <span><strong>{entry.student.firstName} {entry.student.lastName}</strong><small className="muted block">Parent: {entry.student.parentName}</small></span>
                        </span>
                      </td>
                      <td><span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{entry.student.level}</span></td>
                      <td>{entry.attended} / {entry.assigned}</td>
                      <td><strong>{formatHours(entry.minutes)}</strong><small className="muted block">{formatDuration(entry.minutes)}</small></td>
                      <td>{entry.games}</td>
                      <td>
                        <span className="progress-cell">
                          <span className="progress-track"><span className="progress-fill" style={{ width: `${entry.attendancePct}%` }} /></span>
                          <span className="small">{entry.attendancePct}%</span>
                        </span>
                      </td>
                    </tr>
                  )
                })}
                {visibleRows.length === 0 && <tr><td colSpan="6" className="table-empty">No student activity in this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card monthly-card" aria-label="Monthly trend">
          <div className="section-head"><h3>Monthly trend</h3><span className="muted small">Last {monthly.length} active month{monthly.length === 1 ? '' : 's'}</span></div>
          {monthly.length === 0 && <p className="muted small">No classes in this period.</p>}
          <ul className="month-list">
            {monthly.map((entry) => (
              <li key={entry.key}>
                <div className="month-row-top">
                  <strong>{monthLabel(entry.key)}</strong>
                  <span className="muted small">{formatHours(entry.minutes)} · {entry.games} games</span>
                </div>
                <div className="month-bar"><span style={{ width: `${entry.barPct}%` }} /></div>
                <span className="muted small">{entry.sessions} class{entry.sessions === 1 ? '' : 'es'}</span>
              </li>
            ))}
          </ul>
          <p className="report-footnote muted small">Generated {generatedOn} · Times are actual attended minutes.</p>
        </section>
      </div>
    </div>
  )
}
