import axios from 'axios'

const api = axios.create({ baseURL: '/api', timeout: 300_000 })

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('access_token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

// ── Documents ────────────────────────────────────────────────────────────────
export const uploadDocument     = (file, onProgress) => {
  const form = new FormData(); form.append('file', file)
  return api.post('/documents/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: e => onProgress?.(e.total ? Math.round(e.loaded * 100 / e.total) : 0),
  }).then(r => r.data)
}
export const pollDocumentStatus = id => api.get(`/documents/status/${id}`).then(r => r.data)
export const listDocuments      = ()  => api.get('/documents').then(r => r.data)
export const deleteDocument     = id  => api.delete(`/documents/${id}`).then(r => r.data)

// ── JARVIS study tools ───────────────────────────────────────────────────────
export const jarvisLearning    = ()                    => api.get('/jarvis/learning').then(r => r.data)
export const jarvisDocState    = id                    => api.get(`/jarvis/learning/${id}`).then(r => r.data)
export const jarvisSummarize   = (document_id, topic)  => api.post('/jarvis/summarize',  { document_id, topic, count: 5 }).then(r => r.data)
export const jarvisFlashcards  = (document_id, topic, count=8) => api.post('/jarvis/flashcards', { document_id, topic, count }).then(r => r.data)
export const jarvisQuiz        = (document_id, topic, count=5) => api.post('/jarvis/quiz',       { document_id, topic, count }).then(r => r.data)
export const jarvisExplain     = (concept, document_id=null, style='normal') => api.post('/jarvis/explain', { concept, document_id, style }).then(r => r.data)
export const jarvisNotes       = (document_id, topic)  => api.post('/jarvis/notes',     { document_id, topic, count: 5 }).then(r => r.data)
export const jarvisRoadmap     = (document_id, topic)  => api.post('/jarvis/roadmap',   { document_id, topic, count: 5 }).then(r => r.data)

// ── Chat (RAG) ───────────────────────────────────────────────────────────────
export const sendChatMessage = (question, opts = {}) =>
  api.post('/chat', { question, document_ids: opts.documentIds ?? null, history: opts.history ?? null }).then(r => r.data)

// ── Chat (General) ───────────────────────────────────────────────────────────
export const sendGeneralMessage = (question, opts = {}) =>
  api.post('/chat/general', { question, history: opts.history ?? null }).then(r => r.data)

// ── SSE streaming ────────────────────────────────────────────────────────────
async function _stream(url, body, { onToken, onDone, onError, signal } = {}) {
  try {
    const token = localStorage.getItem('access_token')
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body), signal,
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }))
      onError?.(err.detail || 'Request failed'); return
    }
    const reader  = res.body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
      const lines = buf.split('\n'); buf = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue
        try {
          const d = JSON.parse(line.slice(6))
          if (d.error) { onError?.(d.error); return }
          if (d.done)  { onDone?.({ answer: d.answer, sources: d.sources || [], model_used: d.model_used }); return }
          if (d.token)  onToken?.(d.token)
        } catch { /* skip */ }
      }
    }
  } catch (e) { if (e?.name !== 'AbortError') onError?.(e?.message || 'Stream failed') }
}
export const streamChatMessage   = (q, opts) => _stream('/api/chat/stream',         { question: q, document_ids: opts.documentIds ?? null, history: opts.history ?? null }, opts)
export const streamGeneralMessage = (q, opts) => _stream('/api/chat/general/stream', { question: q, history: opts.history ?? null }, opts)

// ── Evaluate ─────────────────────────────────────────────────────────────────
export const runEvaluation = (testSet = null) => api.post('/evaluate', { test_set: testSet }).then(r => r.data)

// ── Resources ─────────────────────────────────────────────────────────────────
export const searchResources = q => api.get('/resources/all',      { params: { q } }).then(r => r.data)
export const searchWikipedia = q => api.get('/resources/wikipedia', { params: { q } }).then(r => r.data)

// ── Health ───────────────────────────────────────────────────────────────────
export const getHealth = () => api.get('/health', { timeout: 5000 }).then(r => r.data)

// ── Error helper ─────────────────────────────────────────────────────────────
export const extractErrorMessage = e =>
  axios.isAxiosError(e) ? (e.response?.data?.detail || e.message) : String(e)
