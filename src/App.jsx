import { useEffect } from 'react'
import { AppProviders, navigate, useAuth, useHashPath, useToast } from './lib/store.jsx'
import Icon, { KnightLogo } from './components/Icons.jsx'
import Login from './pages/Login.jsx'
import Dashboard from './pages/Dashboard.jsx'
import CreateClassroom from './pages/CreateClassroom.jsx'
import ClassroomDetails from './pages/ClassroomDetails.jsx'
import LiveClassroom from './pages/LiveClassroom.jsx'
import Reports from './pages/Reports.jsx'
import Settings from './pages/Settings.jsx'

function Sidebar({ path }) {
  const { coach, logout } = useAuth()
  const notify = useToast()
  const items = [
    { path: '/', label: 'Classrooms', icon: 'dashboard' },
    { path: '/classrooms/new', label: 'Create classroom', icon: 'plus' },
    { path: '/reports', label: 'Reports', icon: 'chart' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ]

  const isActive = (itemPath) => {
    if (itemPath === '/') return path === '/' || path.startsWith('/classrooms/')
    return path === itemPath || path.startsWith(`${itemPath}/`)
  }

  async function handleLogout() {
    await logout()
    notify('Signed out.', 'info')
  }

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <button type="button" className="sidebar-brand" onClick={() => navigate('/')} title="Gambit Coaching Platform">
        <KnightLogo size={38} />
      </button>
      <nav className="sidebar-nav">
        {items.map((item) => (
          <button
            key={item.path}
            type="button"
            className={`nav-icon-btn ${isActive(item.path) ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
            title={item.label}
            aria-label={item.label}
            aria-current={isActive(item.path) ? 'page' : undefined}
          >
            <Icon name={item.icon} size={20} />
            <span className="nav-tooltip">{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-avatar" title={`${coach?.name || 'Coach'} · ${coach?.email || ''}`}>
          {(coach?.name || 'C').slice(0, 1).toUpperCase()}
        </div>
        <button type="button" className="nav-icon-btn logout" onClick={handleLogout} title="Logout" aria-label="Logout">
          <Icon name="logout" size={20} />
          <span className="nav-tooltip">Logout</span>
        </button>
      </div>
    </aside>
  )
}

function Router({ path }) {
  if (path === '/' || path === '') return <Dashboard />
  if (path === '/classrooms/new') return <CreateClassroom />
  const liveMatch = path.match(/^\/classrooms\/([^/]+)\/live$/)
  if (liveMatch) return <LiveClassroom classroomId={liveMatch[1]} />
  const detailsMatch = path.match(/^\/classrooms\/([^/]+)$/)
  if (detailsMatch) return <ClassroomDetails classroomId={detailsMatch[1]} />
  if (path === '/reports') return <Reports />
  if (path === '/settings') return <Settings />
  return <Dashboard />
}

function Shell() {
  const { isAuthenticated, authLoading } = useAuth()
  const path = useHashPath()

  useEffect(() => {
    if (!authLoading && !isAuthenticated && path !== '/login') {
      navigate('/login')
    }
  }, [authLoading, isAuthenticated, path])

  useEffect(() => {
    if (!authLoading && isAuthenticated && path === '/login') {
      navigate('/')
    }
  }, [authLoading, isAuthenticated, path])

  if (authLoading) {
    return (
      <div className="auth-loading-screen">
        <KnightLogo size={52} />
        <p>Checking your coach session…</p>
      </div>
    )
  }

  if (!isAuthenticated) return <Login />

  return (
    <div className="app-shell">
      <Sidebar path={path} />
      <div className="app-main">
        <Router path={path} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AppProviders>
      <Shell />
    </AppProviders>
  )
}
