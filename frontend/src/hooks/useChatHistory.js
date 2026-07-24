/**
 * Chat history — persisted in localStorage.
 * Each session = { id, title, mode, messages[], createdAt, updatedAt }
 */
import { useState, useCallback, useEffect } from 'react'

const STORAGE_KEY = 'docchat_sessions'
const MAX_SESSIONS = 50

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') }
  catch { return [] }
}
function save(sessions) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_SESSIONS))) }
  catch { /* storage full */ }
}

function makeId() { return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` }

function titleFromMessage(msg) {
  return msg?.content?.slice(0, 45) || 'New Chat'
}

export function useChatHistory() {
  const [sessions, setSessions]         = useState(load)
  const [activeSessionId, setActiveId]  = useState(null)

  // Persist whenever sessions change
  useEffect(() => { save(sessions) }, [sessions])

  // Active session object
  const activeSession = sessions.find(s => s.id === activeSessionId) || null

  // Create a new blank session
  const createSession = useCallback((mode = 'general') => {
    const id = makeId()
    const session = {
      id,
      title: 'New Chat',
      mode,           // 'general' | 'rag'
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    setSessions(prev => [session, ...prev])
    setActiveId(id)
    return id
  }, [])

  // Add a message to the active session
  const addMessage = useCallback((sessionId, message) => {
    setSessions(prev => prev.map(s => {
      if (s.id !== sessionId) return s
      const msgs    = [...s.messages, message]
      const title   = s.title === 'New Chat' && message.role === 'user'
        ? titleFromMessage(message) : s.title
      return { ...s, messages: msgs, title, updatedAt: new Date().toISOString() }
    }))
  }, [])

  // Update last message in session (for streaming)
  const updateLastMessage = useCallback((sessionId, updater) => {
    setSessions(prev => prev.map(s => {
      if (s.id !== sessionId) return s
      const msgs = [...s.messages]
      if (msgs.length > 0) msgs[msgs.length - 1] = updater(msgs[msgs.length - 1])
      return { ...s, messages: msgs, updatedAt: new Date().toISOString() }
    }))
  }, [])

  // Switch to an existing session
  const switchSession = useCallback((id) => setActiveId(id), [])

  // Delete a session
  const deleteSession = useCallback((id) => {
    setSessions(prev => prev.filter(s => s.id !== id))
    setActiveId(prev => prev === id ? null : prev)
  }, [])

  // Clear all sessions
  const clearAll = useCallback(() => {
    setSessions([])
    setActiveId(null)
  }, [])

  // Update session mode
  const setMode = useCallback((sessionId, mode) => {
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, mode } : s))
  }, [])

  return {
    sessions,
    activeSession,
    activeSessionId,
    createSession,
    addMessage,
    updateLastMessage,
    switchSession,
    deleteSession,
    clearAll,
    setMode,
  }
}
