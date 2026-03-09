import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getMe } from './api/auth'
import { useStore } from './store'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import UploadPage from './pages/UploadPage'
import GraphPage from './pages/GraphPage'
import TimelinePage from './pages/TimelinePage'
import AgentHealthPage from './pages/AgentHealthPage'
import RagPage from './pages/RagPage'
import EventFeedPage from './pages/EventFeedPage'
import RunTimelinePage from './pages/RunTimelinePage'
import HelpPage from './pages/HelpPage'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useStore((s) => s.token)
  if (!token) return <Navigate to="/login" replace />
  return <>{children}</>
}

function NavBar() {
  const user = useStore((s) => s.user)
  const logout = useStore((s) => s.logout)
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const links = [
    { to: '/', label: 'Dashboard' },
    { to: '/upload', label: 'Upload' },
    { to: '/graph', label: 'Graph' },
    { to: '/timeline', label: 'Runs' },
    { to: '/health', label: 'Health' },
    { to: '/rag', label: 'Ask AI' },
    { to: '/events', label: 'Live' },
    { to: '/help', label: 'Help' },
  ]

  return (
    <nav className="h-16 border-b border-gray-800 bg-gray-900/50 backdrop-blur-sm flex items-center px-6 sticky top-0 z-50">
      <span className="text-xl font-bold mr-8">
        <span className="text-indigo-400">Mnemo</span>
        <span className="text-emerald-400">DS</span>
      </span>
      <div className="flex gap-1">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === '/'}
            className={({ isActive }) =>
              `px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive ? 'bg-indigo-600/20 text-indigo-400' : 'text-gray-400 hover:text-gray-200'
              }`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-4">
        {user && <span className="text-sm text-gray-500">{user.username}</span>}
        <button onClick={handleLogout} className="text-sm text-gray-500 hover:text-gray-300">
          Logout
        </button>
      </div>
    </nav>
  )
}

export default function App() {
  const token = useStore((s) => s.token)
  const setAuth = useStore((s) => s.setAuth)

  const { data: user } = useQuery({
    queryKey: ['me'],
    queryFn: getMe,
    enabled: !!token,
    retry: false,
  })

  useEffect(() => {
    if (user && token) {
      setAuth(user, token)
    }
  }, [user, token, setAuth])

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <div className="min-h-screen">
              <NavBar />
              <main className="p-6">
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/upload" element={<UploadPage />} />
                  <Route path="/graph" element={<GraphPage />} />
                  <Route path="/timeline" element={<TimelinePage />} />
                  <Route path="/health" element={<AgentHealthPage />} />
                  <Route path="/rag" element={<RagPage />} />
                  <Route path="/events" element={<EventFeedPage />} />
                  <Route path="/runs/:runId" element={<RunTimelinePage />} />
                  <Route path="/help" element={<HelpPage />} />
                </Routes>
              </main>
            </div>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}
