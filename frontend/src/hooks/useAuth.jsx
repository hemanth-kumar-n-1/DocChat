import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import axios from 'axios'

const AuthContext = createContext(null)

const api = axios.create({ baseURL: '/api', timeout: 30000 })

// Attach token to every request
api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('access_token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null)
  const [loading, setLoading] = useState(true)

  // On mount, restore session from localStorage
  useEffect(() => {
    const token = localStorage.getItem('access_token')
    const saved = localStorage.getItem('docchat_user')
    if (token && saved) {
      try { setUser(JSON.parse(saved)) } catch { /* ignore */ }
    }
    setLoading(false)
  }, [])

  const saveSession = (data) => {
    localStorage.setItem('access_token',  data.access_token)
    localStorage.setItem('refresh_token', data.refresh_token)
    localStorage.setItem('docchat_user',  JSON.stringify(data.user))
    setUser(data.user)
  }

  const clearSession = () => {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('docchat_user')
    setUser(null)
  }

  const register = useCallback(async (email, username, password, fullName, role = 'student') => {
    const { data } = await api.post('/auth/register', { email, username, password, full_name: fullName, role })
    saveSession(data)
    return data.user
  }, [])

  const login = useCallback(async (email, password, remember = false) => {
    const { data } = await api.post('/auth/login', { email, password, remember })
    saveSession(data)
    return data.user
  }, [])

  const logout = useCallback(() => clearSession(), [])

  const updateProfile = useCallback(async (updates) => {
    const { data } = await api.put('/auth/me', updates)
    const updated = { ...user, ...data }
    localStorage.setItem('docchat_user', JSON.stringify(updated))
    setUser(updated)
    return updated
  }, [user])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    await api.post('/auth/change-password', { current_password: currentPassword, new_password: newPassword })
  }, [])

  const forgotPassword = useCallback(async (email) => {
    await api.post('/auth/forgot-password', { email })
  }, [])

  const resetPassword = useCallback(async (token, password) => {
    await api.post('/auth/reset-password', { token, password })
  }, [])

  const verifyEmail = useCallback(async (token) => {
    await api.post(`/auth/verify-email?token=${token}`)
    if (user) {
      const updated = { ...user, is_verified: true }
      localStorage.setItem('docchat_user', JSON.stringify(updated))
      setUser(updated)
    }
  }, [user])

  const googleLogin = useCallback(async (idToken) => {
    const { data } = await api.post('/auth/google', { id_token: idToken })
    saveSession(data)
    return data.user
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me')
      const updated = { ...user, ...data }
      localStorage.setItem('docchat_user', JSON.stringify(updated))
      setUser(updated)
    } catch { clearSession() }
  }, [user])

  return (
    <AuthContext.Provider value={{
      user, loading, isAuthenticated: !!user,
      register, login, logout,
      updateProfile, changePassword,
      forgotPassword, resetPassword,
      verifyEmail, googleLogin, refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

export { api as authApi }
