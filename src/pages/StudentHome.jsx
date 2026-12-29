import { useEffect, useMemo } from 'react'
import { navigate, useAuth, useData } from '../lib/store.jsx'
import { classroomDate, formatDate, formatDateTime, formatDuration, formatHours, LEVELS, LEVEL_META } from '../lib/data.js'
import Icon from '../components/Icons.jsx'

export default function StudentHome() {
  const { student } = useAuth()
  const { classrooms, joinRequests, joinLiveClassroom } = useData()

  const myClassrooms = useMemo(() => {
    if (!student) return []
    return classrooms
      .filter((classroom) => Boolean(classroom.attendance?.[student.id]))
      .sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1
        if (b.status === 'live' && a.status !== 'live') return 1
        return new Date(classroomDate(b)).getTime() - new Date(classroomDate(a)).getTime()
      })
  }, [classrooms, student])

  const liveClassroom = myClassrooms.find((classroom) => classroom.status === 'live')
  const openClassroom = classrooms.find((classroom) => classroom.status === 'live')
  const studentLevel = LEVELS.includes(student?.level) ? student.level : LEVELS[0]
  const awaitingAdmission = Boolean(openClassroom && joinRequests[openClassroom.id])
  // Public ("open to all") classes put the student straight into the coach's waiting room.
  useEffect(() => {
    if (!student || !openClassroom || liveClassroom) return
    if (!openClassroom.openToAll || joinRequests[openClassroom.id]) return
    joinLiveClassroom(openClassroom.id, studentLevel)
  }, [student, openClassroom, liveClassroom, joinRequests, joinLiveClassroom, studentLevel])

  if (!student) return null

  const meta = LEVEL_META[student.level] || {}
  const attendedRows = myClassrooms.map((classroom) => classroom.attendance?.[student.id]).filter((row) => row?.attended)
  const totalMinutes = attendedRows.reduce((sum, row) => sum + (row.minutes || 0), 0)
  const totalGames = attendedRows.reduce((sum, row) => sum + (row.games || 0), 0)

  return (
    <div className="page student-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Student Online Classroom</p>
          <h1>My classroom</h1>
          <p className="page-sub">Welcome, {student.firstName} {student.lastName}. Your coach will admit you from the waiting room when class begins.</p>
        </div>
        <span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{student.level ? `${student.level} group` : 'Student'}</span>
      </header>

      <section className="kpi-grid" aria-label="My progress">
        <article className="kpi-card amber"><div className="kpi-icon"><Icon name="calendar" size={20} /></div><div><p>Classes attended</p><strong>{attendedRows.length}</strong><span>of {myClassrooms.length} assigned</span></div></article>
        <article className="kpi-card blue"><div className="kpi-icon"><Icon name="clock" size={20} /></div><div><p>Coaching hours</p><strong>{formatHours(totalMinutes)}</strong><span>{formatDuration(totalMinutes)} in class</span></div></article>
        <article className="kpi-card green"><div className="kpi-icon"><Icon name="trophy" size={20} /></div><div><p>Games played</p><strong>{totalGames}</strong><span>Across all sessions</span></div></article>
      </section>

      <section className="student-live-card card">
        {liveClassroom ? (
          <>
            <div>
              <span className="status-badge live"><span className="pulse-dot" /> Live now</span>
              <h2>{liveClassroom.title}</h2>
              <p className="muted">
                <Icon name="calendar" size={14} /> {formatDateTime(classroomDate(liveClassroom))} · <Icon name="clock" size={14} /> {formatDuration(liveClassroom.durationMin)} · {liveClassroom.attendance?.[student.id]?.level || studentLevel} session
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => navigate(`/classrooms/${liveClassroom.id}/live`)}>
              <Icon name="play" size={17} /> Join live classroom
            </button>
          </>
        ) : openClassroom ? (
          <>
            <div>
              <span className="status-badge live"><span className="pulse-dot" /> Live now</span>
              <h2>{openClassroom.title}</h2>
              <p className="muted">
                <Icon name="calendar" size={14} /> {formatDateTime(classroomDate(openClassroom))} · <Icon name="clock" size={14} /> {formatDuration(openClassroom.durationMin)} · {studentLevel} session
              </p>
              <p className="muted small">
                {awaitingAdmission
                  ? 'You are in the waiting room — your coach has been notified and you will join automatically once admitted.'
                  : openClassroom.openToAll
                    ? 'This class is open to all — joining the waiting room…'
                    : 'This class is private. Ask your coach to admit you to the classroom.'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-lg"
              disabled={awaitingAdmission}
              onClick={() => joinLiveClassroom(openClassroom.id, studentLevel)}
            >
              <Icon name="play" size={17} /> {awaitingAdmission ? 'Waiting for coach to admit you…' : openClassroom.openToAll ? 'Join waiting room' : 'Ask to join class'}
            </button>
          </>
        ) : (
          <div>
            <span className="status-badge"><Icon name="clock" size={13} /> Waiting for coach</span>
            <h2>No live classroom right now</h2>
            <p className="muted">Keep this page open — as soon as your coach starts a class you will be alerted here and can join the waiting room.</p>
          </div>
        )}
      </section>

      <section className="class-list-section" aria-label="My classes">
        <div className="section-head"><h2>My classes</h2><span className="muted small">{myClassrooms.length} total</span></div>
        <div className="class-grid">
          {myClassrooms.map((classroom) => {
            const row = classroom.attendance?.[student.id]
            const isLive = classroom.status === 'live'
            return (
              <article key={classroom.id} className={`class-card ${isLive ? 'live' : ''}`}>
                <div className="class-card-top">
                  <span className={`status-badge ${isLive ? 'live' : classroom.status}`}>
                    {isLive ? <><span className="pulse-dot" /> Live now</> : 'Completed'}
                  </span>
                  <span className="class-duration"><Icon name="clock" size={14} /> {formatDuration(classroom.durationMin)}</span>
                </div>
                <h3>{classroom.title}</h3>
                <p className="class-date"><Icon name="calendar" size={14} /> {formatDate(classroomDate(classroom))}</p>
                <div className="level-chip-row">
                  <span className={`status-pill ${isLive || row?.attended ? 'yes' : 'no'}`}>
                    {isLive ? (row?.attended ? 'In class' : 'Waiting') : row?.attended ? 'Attended' : 'Absent'}
                  </span>
                  <span className="level-mini" style={{ background: meta.soft, color: meta.color }}>{row?.minutes ? formatDuration(row.minutes) : '—'}</span>
                  <span className="level-mini" style={{ background: meta.soft, color: meta.color }}>{row?.games || 0} games</span>
                </div>
                <div className="class-card-foot">
                  <span className="muted small">{row?.level || studentLevel} session</span>
                  <button type="button" className={`btn ${isLive ? 'btn-primary' : 'btn-outline'} btn-sm`} onClick={() => navigate(`/classrooms/${classroom.id}/live`)}>
                    {isLive ? 'Join class' : 'Review board'}
                  </button>
                </div>
              </article>
            )
          })}
          {myClassrooms.length === 0 && (
            <div className="empty-state card">
              <Icon name="calendar" size={26} />
              <strong>No classes assigned yet</strong>
              <p>Your coach will add you to a classroom soon.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
