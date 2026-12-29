import { useEffect } from 'react'
import { AppProviders, navigate, useAuth, useHashPath, useToast } from '../lib/store.jsx'
import Icon, { KnightLogo } from '../components/Icons.jsx'
import Login from '../pages/Login.jsx'
import LiveClassroom from '../pages/LiveClassroom.jsx'
import Reports from '../pages/Reports.jsx'
import StudentHome from '../pages/StudentHome.jsx'

// Student Online Classroom build. Only student pages are imported here — no coach dashboard,
// classroom management, settings or chess engine are part of this bundle.
const NAV_ITEMS = [
  { path: '/student', label: 'My classrooms', icon: 'dashboard' },
  { path: '/reports', label: 'My progress', icon: 'chart' },
]

function isActive(path, itemPath) {
  if (itemPath === '/student') return path === '/student' || path === '/' || path === '' || path.startsWith('/classrooms/')
  return path === itemPath || path.startsWith(`${itemPath}/`)
}

function StudentSidebar({ path }) {
  const { student, logout } = useAuth()
  const notify = useToast()
  const displayName = `${student?.firstName || ''} ${student?.lastName || ''}`.trim() || 'Student'

  async function handleLogout() {
    await logout()
    notify('Signed out.', 'info')
  }

  return (
    <aside className="sidebar" aria-label="Student Online Classroom navigation">
      <button type="button" className="sidebar-brand" onClick={() => navigate('/student')} title="Student Online Classroom · Gambit Chess Academy">
        <KnightLogo size={38} />
      </button>
      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.path}
            type="button"
            className={`nav-icon-btn ${isActive(path, item.path) ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
            title={item.label}
            aria-label={item.label}
            aria-current={isActive(path, item.path) ? 'page' : undefined}
          >
            <Icon name={item.icon} size={20} />
            <span className="nav-tooltip">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-avatar" title={displayName}>
          {displayName.slice(0, 1).toUpperCase()}
        </div>
        <button type="button" className="nav-icon-btn logout" onClick={handleLogout} title="Logout" aria-label="Logout">
          <Icon name="logout" size={20} />
          <span className="nav-tooltip">Logout</span>
        </button>
      </div>
    </aside>
  )
}

function StudentRouter({ path }) {
  const liveMatch = path.match(/^\/classrooms\/([^/]+)\/live$/)
  if (liveMatch) return <LiveClassroom classroomId={liveMatch[1]} />
  if (path === '/reports') return <Reports />
  return <StudentHome />
}

function StudentShell() {
  const { isAuthenticated, authLoading } = useAuth()
  const path = useHashPath()

  useEffect(() => {
    if (!authLoading && !isAuthenticated && path !== '/login') navigate('/login')
  }, [authLoading, isAuthenticated, path])

  useEffect(() => {
    if (!authLoading && isAuthenticated && path === '/login') navigate('/student')
  }, [authLoading, isAuthenticated, path])

  if (authLoading) {
    return (
      <div className="auth-loading-screen">
        <KnightLogo size={52} />
        <p>Checking your session…</p>
      </div>
    )
  }

  if (!isAuthenticated) return <Login mode="student" />

  return (
    <div className="app-shell">
      <StudentSidebar path={path} />
      <div className="app-main">
        <StudentRouter path={path} />
      </div>
    </div>
  )
}

export default function StudentApp() {
  return (
    <AppProviders>
      <StudentShell />
    </AppProviders>
  )
}
