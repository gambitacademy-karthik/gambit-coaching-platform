import { useMemo, useState } from 'react'
import { useAuth, useData, useToast } from '../lib/store.jsx'
import { INITIAL_STUDENT_PASSWORD, initials, LEVEL_META, LEVELS } from '../lib/data.js'
import Icon from '../components/Icons.jsx'

function LockSwitch({ locked, onChange, label }) {
  return (
    <label className="lock-switch" title={locked ? 'Demographic changes are locked' : 'Demographic changes are allowed'}>
      <input type="checkbox" checked={locked} onChange={(event) => onChange(event.target.checked)} aria-label={label} />
      <span className={`lock-track ${locked ? 'on' : ''}`}><span className="lock-thumb" /></span>
      <span className="lock-label">{locked ? 'Locked' : 'Open'}</span>
    </label>
  )
}

export default function Settings() {
  const { coach, logout } = useAuth()
  const { students, preferences, updateStudent, setStudentLock, updatePreferences, resetDemo } = useData()
  const notify = useToast()
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState('All')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(null)
  const [revealPassword, setRevealPassword] = useState(false)

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase()
    return students.filter((student) => {
      if (levelFilter !== 'All' && student.level !== levelFilter) return false
      if (!search) return true
      return `${student.firstName} ${student.lastName} ${student.email} ${student.parentName} ${student.parentPhone}`.toLowerCase().includes(search)
    })
  }, [students, query, levelFilter])

  const allLocked = students.length > 0 && students.every((student) => student.demographicsLocked)

  function toggleAll(nextLocked) {
    students.forEach((student) => setStudentLock(student.id, nextLocked))
    notify(nextLocked ? 'Demographic changes locked for all students.' : 'Demographic changes unlocked for all students.', nextLocked ? 'info' : 'success')
  }

  function openEdit(student) {
    if (student.demographicsLocked) {
      notify(`${student.firstName}’s details are locked. Unlock changes first to edit.`, 'error')
      return
    }
    setEditing(student)
    setForm({
      firstName: student.firstName,
      lastName: student.lastName,
      dob: student.dob,
      parentName: student.parentName,
      parentPhone: student.parentPhone,
      email: student.email,
      level: student.level,
    })
  }

  function handleSave(event) {
    event.preventDefault()
    if (!editing || !form) return
    if (!form.firstName.trim() || !form.lastName.trim()) {
      notify('First and last name are required.', 'error')
      return
    }
    updateStudent(editing.id, {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      dob: form.dob,
      parentName: form.parentName.trim(),
      parentPhone: form.parentPhone.trim(),
      email: form.email.trim(),
      level: form.level,
    })
    notify(`${form.firstName}’s demographics updated.`, 'success')
    setEditing(null)
    setForm(null)
  }

  async function handleLogout() {
    await logout()
    notify('Signed out.', 'info')
  }

  function handleReset() {
    if (!window.confirm('Reset all demo classrooms, students and settings back to the seeded data?')) return
    resetDemo()
    notify('Demo data reset.', 'info')
  }

  return (
    <div className="page settings-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Academy settings</h1>
          <p className="page-sub">Student demographics, change restrictions, parent report preferences and your account.</p>
        </div>
        <button type="button" className="btn btn-outline danger" onClick={handleLogout}>
          <Icon name="logout" size={16} /> Logout
        </button>
      </header>

      <section className="card settings-card">
        <div className="settings-head">
          <div>
            <h2>Student demographics</h2>
            <p className="muted small">Restrict changes so student records stay accurate. Locked students can only be edited after you unlock them here.</p>
            <p className="muted small student-logins-note">
              Students sign in on the same login page with their username (e.g. <code>@{students[0]?.username || 'gambit_1'}</code>). Initial password for all accounts:{' '}
              {revealPassword ? <strong>{INITIAL_STUDENT_PASSWORD}</strong> : <button type="button" className="text-link" onClick={() => setRevealPassword(true)}>Click to Reveal</button>}
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => toggleAll(!allLocked)}>
            <Icon name={allLocked ? 'unlock' : 'lock'} size={15} /> {allLocked ? 'Unlock all' : 'Lock all'}
          </button>
        </div>

        <div className="table-toolbar">
          <label className="search-input grow">
            <Icon name="search" size={16} />
            <input type="search" placeholder="Search students, parents or phone…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label className="select-wrap sm">
            <select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label="Filter by level">
              <option value="All">All levels</option>
              {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </label>
        </div>

        <div className="table-scroll">
          <table className="data-table settings-table">
            <thead>
              <tr><th>Student</th><th>Level</th><th>Date of birth</th><th>Parent / guardian</th><th>Contact</th><th>Changes</th><th /></tr>
            </thead>
            <tbody>
              {visible.map((student) => {
                const meta = LEVEL_META[student.level]
                return (
                  <tr key={student.id}>
                    <td>
                      <span className="person-cell">
                        <span className="avatar sm" style={{ background: meta.soft, color: meta.color }}>{initials(student)}</span>
                        <span><strong>{student.firstName} {student.lastName}</strong><small className="muted block">@{student.username} · {student.email}</small></span>
                      </span>
                    </td>
                    <td><span className="level-pill" style={{ background: meta.soft, color: meta.color }}>{student.level}</span></td>
                    <td>{student.dob}</td>
                    <td>{student.parentName}</td>
                    <td>{student.parentPhone}</td>
                    <td><LockSwitch locked={student.demographicsLocked} onChange={(next) => { setStudentLock(student.id, next); notify(`${student.firstName}’s changes ${next ? 'locked' : 'unlocked'}.`, next ? 'info' : 'success') }} label={`Restrict changes for ${student.firstName}`} /></td>
                    <td>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(student)} disabled={student.demographicsLocked} title={student.demographicsLocked ? 'Unlock changes to edit' : 'Edit demographics'}>
                        <Icon name={student.demographicsLocked ? 'lock' : 'edit'} size={15} /> Edit
                      </button>
                    </td>
                  </tr>
                )
              })}
              {visible.length === 0 && <tr><td colSpan="7" className="table-empty">No students match your search.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <div className="settings-grid">
        <section className="card settings-card">
          <h2>Parent &amp; report preferences</h2>
          <div className="toggle-list">
            <label className="toggle-row">
              <span><strong>Parents can view reports</strong><small>Allow parents to open attendance and games reports for their child.</small></span>
              <input type="checkbox" checked={Boolean(preferences.parentsCanViewReports)} onChange={(event) => { updatePreferences({ parentsCanViewReports: event.target.checked }); notify('Report preference saved.', 'success') }} />
              <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb" /></span>
            </label>
            <label className="toggle-row">
              <span><strong>Email attendance to parents</strong><small>Send an attendance and games summary after each classroom.</small></span>
              <input type="checkbox" checked={Boolean(preferences.emailAttendanceToParents)} onChange={(event) => { updatePreferences({ emailAttendanceToParents: event.target.checked }); notify('Email preference saved.', 'success') }} />
              <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb" /></span>
            </label>
          </div>
        </section>

        <section className="card settings-card account-card">
          <h2>Coach account</h2>
          <div className="account-row">
            <span className="avatar lg">{initials({ firstName: coach?.name?.split(' ')[0], lastName: coach?.name?.split(' ')[1] || '' })}</span>
            <div>
              <strong>{coach?.name || 'Coach'}</strong>
              <span className="muted small block">{coach?.email}</span>
            </div>
          </div>
          <p className="muted small">Demo data is stored in this browser only. Connect a Supabase project (see README) for real accounts and persistence.</p>
          <div className="account-actions">
            <button type="button" className="btn btn-outline" onClick={handleLogout}><Icon name="logout" size={16} /> Logout</button>
            <button type="button" className="btn btn-ghost" onClick={handleReset}><Icon name="reset" size={16} /> Reset demo data</button>
          </div>
        </section>
      </div>

      {editing && form && (
        <div className="modal-backdrop" role="presentation" onClick={() => { setEditing(null); setForm(null) }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-student-title" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <p className="eyebrow">Student demographics</p>
                <h3 id="edit-student-title">Edit {editing.firstName} {editing.lastName}</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => { setEditing(null); setForm(null) }} aria-label="Close dialog"><Icon name="close" size={18} /></button>
            </div>
            <form className="modal-form" onSubmit={handleSave}>
              <div className="two-col">
                <label className="field"><span>First name</span><input type="text" value={form.firstName} onChange={(event) => setForm((current) => ({ ...current, firstName: event.target.value }))} required /></label>
                <label className="field"><span>Last name</span><input type="text" value={form.lastName} onChange={(event) => setForm((current) => ({ ...current, lastName: event.target.value }))} required /></label>
                <label className="field"><span>Date of birth</span><input type="date" value={form.dob} onChange={(event) => setForm((current) => ({ ...current, dob: event.target.value }))} /></label>
                <label className="field"><span>Level</span>
                  <select value={form.level} onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))}>
                    {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                  </select>
                </label>
                <label className="field"><span>Parent / guardian</span><input type="text" value={form.parentName} onChange={(event) => setForm((current) => ({ ...current, parentName: event.target.value }))} /></label>
                <label className="field"><span>Parent phone</span><input type="tel" value={form.parentPhone} onChange={(event) => setForm((current) => ({ ...current, parentPhone: event.target.value }))} /></label>
              </div>
              <label className="field"><span>Email</span><input type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></label>
              <label className="field"><span>Student login username</span><input type="text" value={editing.username || ''} disabled /></label>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setForm(null) }}>Cancel</button>
                <button type="submit" className="btn btn-primary"><Icon name="check" size={16} /> Save changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
