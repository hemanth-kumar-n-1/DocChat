import { useState, useRef, useEffect, useCallback } from 'react'
import toast from 'react-hot-toast'
import { Send, Plus, Trash2, MessageSquare, FileText, Zap,
         Volume2, VolumeX, RotateCcw, Lightbulb, ChevronLeft, ChevronRight, Mic } from 'lucide-react'
import { streamChatMessage, streamGeneralMessage } from '../api/client'
import { useChatHistory } from '../hooks/useChatHistory'
import { soundSend, soundReceive, soundError, soundClick, soundTyping } from '../hooks/useSounds'
import ChatMessage from '../components/ChatMessage'

const SUGGESTIONS_GENERAL = [
  '⚡ Explain quantum computing simply',
  '🐍 Difference between Python lists and tuples',
  '🌐 How does DNS work?',
  '🤖 What is machine learning?',
]
const SUGGESTIONS_RAG = [
  '📋 Summarise the key points',
  '❓ What are the main topics?',
  '📝 List the most important concepts',
  '🔍 What conclusions are drawn?',
]

export default function ChatPage() {
  const { sessions, activeSession, activeSessionId,
          createSession, addMessage, updateLastMessage,
          switchSession, deleteSession } = useChatHistory()
  const [input, setInput]         = useState('')
  const [loading, setLoading]     = useState(false)
  const [streaming, setStreaming] = useState(false)
  const [soundOn, setSoundOn]     = useState(true)
  const [sidebarOpen, setSidebar] = useState(true)
  const [voiceListening, setVoiceListen] = useState(false)
  const bottomRef = useRef(null)
  const inputRef  = useRef(null)
  const abortRef  = useRef(null)
  const voiceRecRef = useRef(null)

  const play = useCallback((fn) => { if (soundOn) fn() }, [soundOn])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }) }, [activeSession?.messages?.length])

  useEffect(() => {
    if (!activeSessionId && sessions.length === 0) createSession('general')
    else if (!activeSessionId && sessions.length > 0) switchSession(sessions[0].id)
  }, [])

  const mode     = activeSession?.mode || 'general'
  const messages = activeSession?.messages || []

  const buildHistory = useCallback(() =>
    messages.filter(m => !m.streaming && m.content).slice(-12)
      .map(m => ({ role:m.role, content:m.content }))
  , [messages])

  const sendMessage = useCallback(async (override) => {
    const q = (override || input).trim()
    if (!q || loading || !activeSessionId) return
    play(soundSend)
    setInput(''); setLoading(true); setStreaming(true)

    const uid = `u_${Date.now()}`, aid = `a_${Date.now()+1}`
    addMessage(activeSessionId, { id:uid, role:'user',      content:q,   ts:new Date().toISOString() })
    addMessage(activeSessionId, { id:aid, role:'assistant', content:'', streaming:true, ts:new Date().toISOString() })

    const controller = new AbortController()
    abortRef.current = controller
    let streamed = '', tok = 0
    const fn = mode==='rag' ? streamChatMessage : streamGeneralMessage

    await fn(q, {
      history: buildHistory(), signal: controller.signal,
      onToken:  t => { streamed+=t; tok++; if(tok%5===0) play(soundTyping); updateLastMessage(activeSessionId, m => m.id===aid ? {...m,content:streamed,streaming:true} : m) },
      onDone:   ({ answer, sources, model_used }) => {
        play(soundReceive)
        updateLastMessage(activeSessionId, m => m.id===aid ? {...m,content:answer,sources:sources||[],model_used,streaming:false} : m)
        setLoading(false); setStreaming(false); inputRef.current?.focus()
      },
      onError:  err => {
        play(soundError)
        updateLastMessage(activeSessionId, m => m.id===aid ? {...m,content:`⚠ ${err}`,sources:[],streaming:false} : m)
        toast.error(err); setLoading(false); setStreaming(false)
      },
    })
  }, [input, loading, activeSessionId, mode, buildHistory, play, addMessage, updateLastMessage])

  const stop  = () => { abortRef.current?.abort(); setLoading(false); setStreaming(false) }
  const clear = () => { play(soundClick); stop(); if(activeSessionId) deleteSession(activeSessionId); createSession(mode) }
  const kd    = e => { if(e.key==='Enter'&&!e.shiftKey) { e.preventDefault(); sendMessage() } }
  const switchMode = m => { play(soundClick); createSession(m); setInput('') }

  return (
    <div style={{ display:'flex', height:'100%', overflow:'hidden' }}>

      {/* ── Sidebar ──────────────────────────────────────── */}
      <div style={{
        width: sidebarOpen ? 240 : 0, flexShrink:0,
        background:'var(--sidebar-bg)', borderRight:'1px solid var(--border)',
        overflow:'hidden', transition:'width 0.25s ease',
        display:'flex', flexDirection:'column',
      }}>
        {sidebarOpen && <>
          {/* New chat */}
          <div style={{ padding:12, borderBottom:'1px solid var(--border)' }}>
            <button onClick={() => { play(soundClick); createSession(mode) }} style={{
              width:'100%', padding:'9px 12px', borderRadius:12, border:'none', cursor:'pointer',
              background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
              color:'white', fontSize:12, fontWeight:600,
              display:'flex', alignItems:'center', justifyContent:'center', gap:6,
            }}>
              <Plus size={14}/> New Chat
            </button>
          </div>

          {/* Mode */}
          <div style={{ display:'flex', gap:4, padding:'8px 10px', borderBottom:'1px solid var(--border)' }}>
            {[{k:'general',l:'General',i:<Zap size={11}/>},{k:'rag',l:'Docs',i:<FileText size={11}/>}].map(({k,l,i}) => (
              <button key={k} onClick={() => switchMode(k)} style={{
                flex:1, padding:'6px', borderRadius:8, fontSize:11, fontWeight:600, cursor:'pointer',
                display:'flex', alignItems:'center', justifyContent:'center', gap:4,
                background: mode===k ? 'rgba(124,92,252,0.18)' : 'transparent',
                border: `1px solid ${mode===k ? 'rgba(124,92,252,0.4)' : 'transparent'}`,
                color: mode===k ? '#a78bfa' : 'var(--text3)',
              }}>{i}{l}</button>
            ))}
          </div>

          {/* Sessions */}
          <div style={{ flex:1, overflowY:'auto', padding:8 }} className="ss">
            {sessions.length === 0 && (
              <p style={{ fontSize:11, color:'var(--text3)', textAlign:'center', marginTop:16 }}>No chats yet</p>
            )}
            {sessions.map(s => (
              <button key={s.id} onClick={() => { play(soundClick); switchSession(s.id) }} style={{
                width:'100%', display:'flex', alignItems:'center', gap:8,
                padding:'8px 10px', borderRadius:10, cursor:'pointer', textAlign:'left', marginBottom:2,
                background: s.id===activeSessionId ? 'rgba(124,92,252,0.12)' : 'transparent',
                border:`1px solid ${s.id===activeSessionId ? 'rgba(124,92,252,0.3)' : 'transparent'}`,
                color:'var(--text2)', fontSize:11,
              }}>
                {s.mode==='rag' ? <FileText size={11} style={{flexShrink:0,opacity:0.6}}/> : <MessageSquare size={11} style={{flexShrink:0,opacity:0.6}}/>}
                <span style={{ flex:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{s.title||'New Chat'}</span>
                <button onClick={e=>{e.stopPropagation();play(soundClick);deleteSession(s.id)}}
                  style={{ opacity:0, background:'none', border:'none', cursor:'pointer', color:'#f87171', padding:2 }}
                  onMouseEnter={e=>e.currentTarget.style.opacity='1'} onMouseLeave={e=>e.currentTarget.style.opacity='0'}>
                  <Trash2 size={10}/>
                </button>
              </button>
            ))}
          </div>
        </>}
      </div>

      {/* Sidebar toggle tab */}
      <button onClick={() => setSidebar(v=>!v)} style={{
        position:'absolute', left: sidebarOpen ? 240 : 64, top:'50%', transform:'translateY(-50%)',
        zIndex:30, width:16, height:40, borderRadius:'0 8px 8px 0',
        background:'var(--bg3)', border:'1px solid var(--border)',
        cursor:'pointer', color:'var(--text3)', display:'flex', alignItems:'center', justifyContent:'center',
        transition:'left 0.25s ease',
      }}>
        {sidebarOpen ? <ChevronLeft size={11}/> : <ChevronRight size={11}/>}
      </button>

      {/* ── Chat area ────────────────────────────────────── */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0, overflow:'hidden' }}>

        {/* Header */}
        <div style={{
          display:'flex', alignItems:'center', justifyContent:'space-between',
          padding:'10px 18px', borderBottom:'1px solid var(--border)',
          background:'var(--bg)', flexShrink:0,
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <div style={{
              width:28, height:28, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center',
              background: mode==='rag' ? 'rgba(20,184,166,0.15)' : 'rgba(124,92,252,0.15)',
              border: `1px solid ${mode==='rag' ? 'rgba(20,184,166,0.3)' : 'rgba(124,92,252,0.3)'}`,
            }}>
              {mode==='rag' ? <FileText size={13} style={{color:'#2dd4bf'}}/> : <Zap size={13} style={{color:'#a78bfa'}}/>}
            </div>
            <span style={{ fontSize:13, fontWeight:600, color:'var(--text)' }}>
              {mode==='rag' ? 'Document Chat' : 'General AI — JARVIS'}
            </span>
            {streaming && <span style={{ fontSize:10, color:'#a78bfa', display:'flex', alignItems:'center', gap:3 }}><Zap size={9}/>Streaming…</span>}
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:4 }}>
            <button onClick={() => { play(soundClick); setSoundOn(v=>!v) }} style={{
              padding:6, borderRadius:8, border:'1px solid var(--border)', background:'transparent',
              cursor:'pointer', color: soundOn ? '#2dd4bf' : 'var(--text3)',
            }}>
              {soundOn ? <Volume2 size={13}/> : <VolumeX size={13}/>}
            </button>
            <button onClick={clear} style={{
              padding:'5px 10px', borderRadius:8, border:'1px solid var(--border)',
              background:'transparent', cursor:'pointer', color:'var(--text3)', fontSize:11,
              display:'flex', alignItems:'center', gap:4,
            }}>
              <RotateCcw size={11}/> Clear
            </button>
          </div>
        </div>

        {/* Messages */}
        <div style={{ flex:1, overflowY:'auto', padding:'24px 20px', display:'flex', flexDirection:'column', gap:20 }} className="chat-scroll">
          {messages.length === 0 && (
            <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', textAlign:'center', padding:'40px 20px' }}>
              <div style={{
                width:64, height:64, borderRadius:20, marginBottom:16, fontSize:30,
                background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
                display:'flex', alignItems:'center', justifyContent:'center',
                boxShadow:'0 8px 24px rgba(124,92,252,0.4)',
                animation:'float 3s ease-in-out infinite',
              }}>
                {mode==='rag' ? '📄' : '🤖'}
              </div>
              <h2 style={{ fontSize:18, fontWeight:700, color:'var(--text)', margin:'0 0 6px' }}>
                {mode==='rag' ? 'Document Chat' : 'JARVIS — General AI'}
              </h2>
              <p style={{ fontSize:12, color:'var(--text2)', maxWidth:340, margin:'0 0 24px', lineHeight:1.6 }}>
                {mode==='rag'
                  ? 'Ask anything about your uploaded documents. I\'ll answer from your files with source citations.'
                  : 'Ask me anything — I can explain concepts, help with coding, answer questions, and more.'}
              </p>
              <div style={{ display:'flex', flexWrap:'wrap', gap:8, justifyContent:'center', maxWidth:480 }}>
                <p style={{ width:'100%', fontSize:11, color:'var(--text3)', marginBottom:4, display:'flex', alignItems:'center', justifyContent:'center', gap:4 }}>
                  <Lightbulb size={11} style={{color:'#facc15'}}/> Try asking…
                </p>
                {(mode==='rag' ? SUGGESTIONS_RAG : SUGGESTIONS_GENERAL).map((s,i) => (
                  <button key={i} onClick={() => sendMessage(s)} disabled={loading}
                    style={{
                      padding:'8px 14px', borderRadius:20, fontSize:11, cursor:'pointer',
                      background:'rgba(124,92,252,0.08)', border:'1px solid rgba(124,92,252,0.2)',
                      color:'var(--text2)', transition:'all 0.15s',
                    }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map(m => <ChatMessage key={m.id} message={m}/>)}
          <div ref={bottomRef}/>
        </div>

        {/* Input */}
        <div style={{ padding:'12px 20px 16px', borderTop:'1px solid var(--border)', background:'var(--bg)', flexShrink:0 }}>
          <div style={{ maxWidth:860, margin:'0 auto', display:'flex', gap:10, alignItems:'flex-end' }}>
            {/* Voice mic button */}
            <button
              onClick={() => {
                soundClick()
                const SR = window.SpeechRecognition || window.webkitSpeechRecognition
                if (!SR) { toast.error('Voice not supported in this browser. Use Chrome.'); return }
                if (voiceListening) {
                  if (voiceRecRef.current) { try { voiceRecRef.current.stop() } catch {} }
                  setVoiceListen(false)
                  return
                }
                navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
                  stream.getTracks().forEach(t => t.stop())
                  const rec = new SR()
                  rec.lang = 'en-US'; rec.continuous = false; rec.interimResults = true
                  voiceRecRef.current = rec
                  setVoiceListen(true)
                  rec.onresult = (e) => {
                    let interim='', final=''
                    for (let i=e.resultIndex;i<e.results.length;i++) {
                      if(e.results[i].isFinal) final+=e.results[i][0].transcript
                      else interim+=e.results[i][0].transcript
                    }
                    setInput(final || interim)
                  }
                  rec.onend = () => { setVoiceListen(false) }
                  rec.onerror = (e) => {
                    setVoiceListen(false)
                    if (e.error === 'not-allowed') toast.error('Microphone blocked. Allow mic access in browser settings.')
                  }
                  rec.start()
                }).catch(() => toast.error('Allow microphone access to use voice input.'))
              }}
              style={{
                width:46, height:46, borderRadius:12, border:'none', cursor:'pointer', flexShrink:0,
                background: voiceListening ? 'linear-gradient(135deg,#ef4444,#dc2626)' : 'rgba(124,92,252,0.15)',
                display:'flex', alignItems:'center', justifyContent:'center',
                boxShadow: voiceListening ? '0 0 0 3px rgba(239,68,68,0.25)' : 'none',
                transition:'all 0.2s',
                border: `1px solid ${voiceListening ? 'rgba(239,68,68,0.5)' : 'rgba(124,92,252,0.3)'}`,
              }}>
              <Mic size={16} color={voiceListening ? 'white' : '#a78bfa'}/>
            </button>
            <div style={{ flex:1, position:'relative' }}>
              <textarea ref={inputRef} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={kd}
                placeholder={mode==='rag' ? 'Ask about your documents…' : 'Ask anything…'}
                rows={1} disabled={loading} maxLength={4000}
                style={{
                  width:'100%', boxSizing:'border-box', resize:'none', outline:'none',
                  borderRadius:14, padding:'12px 14px', fontSize:13,
                  background:'var(--bg3)', border:'1px solid var(--border2)',
                  color:'var(--text)', minHeight:48, maxHeight:144, overflowY:'auto',
                  lineHeight:1.5, transition:'border-color 0.2s, box-shadow 0.2s',
                  fontFamily:'inherit',
                }}
                onFocus={e => { e.target.style.borderColor='#7c5cfc'; e.target.style.boxShadow='0 0 0 3px rgba(124,92,252,0.12)' }}
                onBlur={e => { e.target.style.borderColor='var(--border2)'; e.target.style.boxShadow='none' }}
                onInput={e => { e.target.style.height='auto'; e.target.style.height=Math.min(e.target.scrollHeight,144)+'px' }}
              />
              {input.length > 3200 && (
                <span style={{ position:'absolute', bottom:8, right:10, fontSize:9, color:'#f97316' }}>{input.length}/4000</span>
              )}
            </div>
            {streaming ? (
              <button onClick={stop} style={{
                width:46, height:46, borderRadius:12, border:'1px solid rgba(239,68,68,0.4)',
                background:'rgba(239,68,68,0.12)', cursor:'pointer', flexShrink:0,
                display:'flex', alignItems:'center', justifyContent:'center',
              }}>
                <span style={{ width:12, height:12, background:'#ef4444', borderRadius:2 }}/>
              </button>
            ) : (
              <button onClick={() => sendMessage()} disabled={!input.trim()||loading} style={{
                width:46, height:46, borderRadius:12, border:'none', cursor:'pointer', flexShrink:0,
                background: input.trim() ? 'linear-gradient(135deg,#5b3fd4,#7c5cfc)' : 'var(--bg3)',
                display:'flex', alignItems:'center', justifyContent:'center',
                opacity: input.trim() ? 1 : 0.4,
                boxShadow: input.trim() ? '0 4px 14px rgba(124,92,252,0.4)' : 'none',
                transition:'all 0.2s',
              }}>
                <Send size={16} color={input.trim() ? 'white' : 'var(--text3)'}/>
              </button>
            )}
          </div>
          <p style={{ textAlign:'center', fontSize:10, color:'var(--text3)', marginTop:6 }}>
            Enter to send · Shift+Enter for new line · {messages.filter(m=>m.role==='user').length} messages
          </p>
        </div>
      </div>
    </div>
  )
}
