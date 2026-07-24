import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { ThemeProvider }  from './hooks/useTheme'
import { AuthProvider, useAuth } from './hooks/useAuth'
import AppShell       from './components/AppShell'
import JarvisVoice    from './components/JarvisVoice'
import AuthPage       from './pages/AuthPage'
import HomePage       from './pages/HomePage'
import ChatPage       from './pages/ChatPage'
import JarvisPage     from './pages/JarvisPage'
import UploadPage     from './pages/UploadPage'
import EvalPage       from './pages/EvalPage'
import ResourcesPage  from './pages/ResourcesPage'
import ProfilePage    from './pages/ProfilePage'
import SettingsPage   from './pages/SettingsPage'
import BookmarksPage  from './pages/BookmarksPage'

/* ── Protected route wrapper ────────────────────────────── */
function Protected() {
  const { isAuthenticated, loading } = useAuth()
  if (loading) return (
    <div className="flex items-center justify-center h-screen" style={{background:'var(--bg)'}}>
      <div className="text-center space-y-3">
        <div className="w-10 h-10 rounded-xl btn-accent mx-auto flex items-center justify-center animate-pulse">⚡</div>
        <p className="text-sm" style={{color:'var(--text2)'}}>Loading DocChat…</p>
      </div>
    </div>
  )
  if (!isAuthenticated) return <Navigate to="/auth" replace />
  return (
    <>
      <Outlet />
      <JarvisVoice />
    </>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public */}
            <Route path="/auth"  element={<AuthPage />} />

            {/* Protected — all inside AppShell */}
            <Route element={<Protected />}>
              <Route element={<AppShell />}>
                <Route path="/home"       element={<HomePage />} />
                <Route path="/chat"       element={<ChatPage />} />
                <Route path="/jarvis"     element={<JarvisPage />} />
                <Route path="/upload"     element={<UploadPage />} />
                <Route path="/resources"  element={<ResourcesPage />} />
                <Route path="/evaluate"   element={<EvalPage />} />
                <Route path="/profile"    element={<ProfilePage />} />
                <Route path="/settings"   element={<SettingsPage />} />
                <Route path="/bookmarks"  element={<BookmarksPage />} />
              </Route>
            </Route>

            {/* Default redirect */}
            <Route path="/"  element={<Navigate to="/auth" replace />} />
            <Route path="*"  element={<Navigate to="/auth" replace />} />
          </Routes>

          <Toaster
            position="bottom-right"
            gutter={8}
            toastOptions={{
              duration: 4000,
              style: {
                background: 'var(--bg2)',
                color: 'var(--text)',
                border: '1px solid var(--border2)',
                backdropFilter: 'blur(20px)',
                fontSize: '13px',
                borderRadius: '14px',
                boxShadow: '0 8px 32px var(--shadow)',
                padding: '12px 16px',
              },
              success: { iconTheme: { primary:'#7c5cfc', secondary:'transparent' }, style:{borderColor:'rgba(124,92,252,0.3)'} },
              error:   { iconTheme: { primary:'#f97316', secondary:'transparent' }, style:{borderColor:'rgba(249,115,22,0.3)'} },
              loading: { iconTheme: { primary:'#38bdf8', secondary:'transparent' }, style:{borderColor:'rgba(56,189,248,0.3)'} },
            }}
          />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
