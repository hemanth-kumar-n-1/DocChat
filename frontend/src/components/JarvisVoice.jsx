/**
 * JarvisVoice — Fixed voice assistant.
 *
 * KEY FIXES:
 * 1. Requests mic permission EXPLICITLY before starting any recognition
 * 2. Uses continuous=true with interimResults=true so user sees text in real-time
 * 3. Detects silence (no-speech) to auto-submit
 * 4. Wake word works: say "JARVIS" or "Hey JARVIS" → JARVIS wakes and listens
 * 5. Works completely in push-to-talk mode too
 */
import { useState, useRef, useEffect, useCallback } from 'react'
import { Mic, MicOff, X, Volume2, VolumeX, Loader2, AlertCircle } from 'lucide-react'
import { speak, stopSpeaking } from '../hooks/useVoice'
import { streamGeneralMessage } from '../api/client'
import { soundClick, soundReceive } from '../hooks/useSounds'

const WAKE_WORDS = ['jarvis', 'hey jarvis', 'ok jarvis', 'hi jarvis']

function Wave({ active, color = '#7c5cfc' }) {
  const bars = 22
  return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:2.5, height:38 }}>
      {Array.from({length:bars}).map((_,i) => (
        <div key={i} style={{
          width:3, borderRadius:3, background:color,
          height: active ? `${5 + Math.abs(Math.sin(i * 0.65 + Date.now()/500)) * 24}px` : '3px',
          opacity: active ? 0.55 + Math.abs(Math.sin(i*0.4))*0.45 : 0.18,
          animation: active ? `bdot ${0.6+(i%6)*0.11}s ease-in-out infinite ${i*0.04}s` : 'none',
          transition: 'height 0.1s ease',
        }}/>
      ))}
    </div>
  )
}

// ── Request mic permission upfront ──────────────────────────────────────────
async function requestMicPermission() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach(t => t.stop()) // stop the stream, we just needed permission
    return true
  } catch {
    return false
  }
}

// ── TTS ──────────────────────────────────────────────────────────────────────
function cleanForTTS(text) {
  return text
    .replace(/#{1,6}\s/g, '').replace(/\*\*(.*?)\*\*/g,'$1').replace(/\*(.*?)\*/g,'$1')
    .replace(/`{1,3}[\s\S]*?`{1,3}/g, 'code').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
    .replace(/[-*•]\s/g,'').replace(/\n+/g,' ').trim().slice(0, 1200)
}

export default function JarvisVoice() {
  const [open, setOpen]         = useState(false)
  const [tts, setTts]           = useState(true)
  const [status, setStatus]     = useState('idle') // idle|listening|thinking|speaking|error
  const [messages, setMessages] = useState([])
  const [liveText, setLiveText] = useState('')     // live interim transcript
  const [errMsg, setErrMsg]     = useState('')
  const [wakeOn, setWakeOn]     = useState(false)
  const [hasMic, setHasMic]     = useState(null)  // null=unknown, true/false
  const [supported]             = useState(() => !!(window.SpeechRecognition || window.webkitSpeechRecognition))

  const recRef    = useRef(null)  // main recognition
  const wakeRef   = useRef(null)  // background wake listener
  const abortRef  = useRef(null)
  const bottomRef = useRef(null)
  const pendingQ  = useRef('')    // accumulates transcript until silence

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }) }, [messages])

  // ── Greet on open ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (open && messages.length === 0) {
      const g = "Hello! I'm JARVIS. Tap the mic button and ask me anything — science, coding, math, your documents — I'll answer everything!"
      addMsg('assistant', g)
      if (tts) { setStatus('speaking'); speak(g, { rate:0.88, pitch:0.78, onEnd:()=>setStatus('idle') }) }
    }
  }, [open])

  function addMsg(role, text) {
    setMessages(p => [...p, { role, text, id: Date.now()+Math.random() }])
  }

  function updateLast(text) {
    setMessages(p => {
      const n = [...p]
      if (n.length && n[n.length-1].streaming) n[n.length-1] = { ...n[n.length-1], text }
      return n
    })
  }

  // ── Send to JARVIS AI ───────────────────────────────────────────────────────
  const askJarvis = useCallback(async (raw) => {
    // Strip wake word from start
    let q = raw.trim()
    for (const w of WAKE_WORDS) q = q.replace(new RegExp(`^${w}[,!.?]?\\s*`, 'gi'), '').trim()
    if (!q || q.length < 2) return

    addMsg('user', q)
    setStatus('thinking')
    stopSpeaking()
    setLiveText('')

    const history = messages.filter(m => !m.streaming).slice(-8).map(m => ({ role:m.role==='user'?'user':'assistant', content:m.text }))
    const pid = Date.now()
    setMessages(p => [...p, { role:'assistant', text:'', id:pid, streaming:true }])

    const controller = new AbortController()
    abortRef.current = controller
    let full = ''

    await streamGeneralMessage(q, {
      history, signal: controller.signal,
      onToken: t => {
        full += t
        setMessages(p => p.map(m => m.id===pid ? {...m, text:full} : m))
      },
      onDone: ({ answer }) => {
        setMessages(p => p.map(m => m.id===pid ? {...m, text:answer, streaming:false} : m))
        setStatus('speaking')
        if (tts) {
          soundReceive()
          speak(cleanForTTS(answer), { rate:0.88, pitch:0.78, onEnd:()=>setStatus('idle') })
        } else setStatus('idle')
      },
      onError: err => {
        setMessages(p => p.map(m => m.id===pid ? {...m, text:`Sorry: ${err}`, streaming:false} : m))
        setStatus('idle')
      },
    })
  }, [messages, tts])

  // ── Build recognition ───────────────────────────────────────────────────────
  function buildRec(opts = {}) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return null
    const rec = new SR()
    rec.lang            = 'en-US'
    rec.continuous      = opts.continuous ?? false
    rec.interimResults  = true
    rec.maxAlternatives = 1
    return rec
  }

  // ── Start listening (main push-to-talk) ─────────────────────────────────────
  const startListening = useCallback(async () => {
    if (status === 'thinking' || status === 'speaking') return

    // Request permission first
    if (hasMic !== true) {
      const got = await requestMicPermission()
      setHasMic(got)
      if (!got) { setErrMsg('Microphone access denied. Allow mic in browser settings.'); setStatus('error'); return }
    }

    stopAll()
    setErrMsg('')
    setLiveText('')
    setStatus('listening')
    pendingQ.current = ''

    const rec = buildRec({ continuous: false })
    if (!rec) { setStatus('error'); setErrMsg('Speech recognition not supported.'); return }
    recRef.current = rec

    rec.onresult = (e) => {
      let interim = '', final = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript
        else interim += e.results[i][0].transcript
      }
      setLiveText(interim || final)
      if (final) pendingQ.current = (pendingQ.current + ' ' + final).trim()
    }

    rec.onerror = (e) => {
      if (e.error === 'no-speech') {
        // Silence — submit what we have
        if (pendingQ.current) { askJarvis(pendingQ.current); pendingQ.current = '' }
        else setStatus('idle')
        return
      }
      if (e.error === 'not-allowed') {
        setHasMic(false)
        setErrMsg('Mic blocked. Click the 🔒 in your browser address bar and allow microphone.')
        setStatus('error')
        return
      }
      setStatus('idle')
      setLiveText('')
    }

    rec.onend = () => {
      // Recognition stopped — submit any pending text
      if (pendingQ.current) { askJarvis(pendingQ.current); pendingQ.current = '' }
      else if (status === 'listening') setStatus('idle')
      setLiveText('')
    }

    try { rec.start() }
    catch (e) { setErrMsg('Could not start mic: ' + e.message); setStatus('error') }
  }, [status, hasMic, askJarvis])

  const stopAll = () => {
    abortRef.current?.abort()
    if (recRef.current) { try { recRef.current.stop() } catch {} recRef.current = null }
    stopSpeaking()
    setStatus('idle')
    setLiveText('')
    pendingQ.current = ''
  }

  // ── Wake word mode ──────────────────────────────────────────────────────────
  const startWakeMode = useCallback(async () => {
    if (hasMic !== true) {
      const got = await requestMicPermission()
      setHasMic(got)
      if (!got) { alert('Microphone permission required for wake word mode.'); return }
    }

    const rec = buildRec({ continuous: true })
    if (!rec) return
    wakeRef.current = rec

    rec.onresult = (e) => {
      const text = Array.from(e.results).map(r => r[0].transcript).join(' ').toLowerCase().trim()
      if (WAKE_WORDS.some(w => text.includes(w))) {
        rec.stop()
        wakeRef.current = null
        setOpen(true)
        speak("Yes sir, I'm listening!", { rate:0.88, pitch:0.78, onEnd: () => startListening() })
      }
    }

    rec.onerror = (e) => {
      if (e.error === 'not-allowed') { setWakeOn(false); return }
      // restart
      setTimeout(() => { try { rec.start() } catch {} }, 1000)
    }

    rec.onend = () => {
      if (wakeRef.current) setTimeout(() => { try { rec.start() } catch {} }, 500)
    }

    try { rec.start() }
    catch { setWakeOn(false) }
  }, [hasMic, startListening])

  const toggleWake = () => {
    soundClick()
    if (wakeOn) {
      if (wakeRef.current) { try { wakeRef.current.stop() } catch {} wakeRef.current = null }
      setWakeOn(false)
    } else {
      setWakeOn(true)
      startWakeMode()
      speak("Wake word mode on. Just say Hey JARVIS anytime!", { rate:0.9, pitch:0.8 })
    }
  }

  const clearChat = () => { soundClick(); stopAll(); setMessages([]); setErrMsg('') }

  const STATUS_CFG = {
    idle:     { color:'rgba(255,255,255,0.35)', label:'Ready — tap mic to speak',   wave:'#7c5cfc' },
    listening:{ color:'#ef4444',               label:'🔴 Listening… speak now',     wave:'#ef4444' },
    thinking: { color:'#a78bfa',               label:'⚙ JARVIS is thinking…',      wave:'#a78bfa' },
    speaking: { color:'#14b8a6',               label:'🔊 JARVIS is speaking…',      wave:'#14b8a6' },
    error:    { color:'#f97316',               label:'⚠ Error — see below',        wave:'#f97316' },
  }
  const sc = STATUS_CFG[status] || STATUS_CFG.idle

  if (!supported) return null

  // ── Floating button ─────────────────────────────────────────────────────────
  if (!open) return (
    <>
      <button onClick={() => { soundClick(); setOpen(true) }}
        title="Open JARVIS Voice Assistant"
        style={{
          position:'fixed', bottom:88, right:24, zIndex:9998,
          width:54, height:54, borderRadius:'50%', border:'none', cursor:'pointer',
          background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', fontSize:24,
          display:'flex', alignItems:'center', justifyContent:'center',
          boxShadow:'0 4px 24px rgba(124,92,252,0.55)',
          animation:'float 3s ease-in-out infinite',
        }}>
        🤖
        <span style={{ position:'absolute', inset:-5, borderRadius:'50%', border:'2px solid rgba(124,92,252,0.35)', animation:'pulse-ring 2s ease-out infinite' }}/>
      </button>
      <button onClick={toggleWake} title={wakeOn ? "Wake word ON" : "Enable wake word"}
        style={{
          position:'fixed', bottom:152, right:28, zIndex:9998,
          width:36, height:36, borderRadius:'50%', cursor:'pointer', fontSize:16,
          display:'flex', alignItems:'center', justifyContent:'center',
          background: wakeOn ? 'rgba(20,184,166,0.2)' : 'rgba(255,255,255,0.07)',
          border:`1px solid ${wakeOn ? 'rgba(20,184,166,0.5)' : 'rgba(255,255,255,0.12)'}`,
          boxShadow: wakeOn ? '0 0 12px rgba(20,184,166,0.5)' : 'none',
          transition:'all 0.2s',
        }}>{wakeOn ? '🎙' : '🔇'}</button>
    </>
  )

  // ── Full panel ──────────────────────────────────────────────────────────────
  return (
    <div style={{
      position:'fixed', bottom:20, right:20, zIndex:9999, width:370, maxHeight:'88vh',
      display:'flex', flexDirection:'column', borderRadius:22, overflow:'hidden',
      background:'linear-gradient(175deg,#1a1040 0%,#0c0c1e 100%)',
      border:'1px solid rgba(124,92,252,0.45)',
      boxShadow:'0 24px 80px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.06)',
    }}>
      <div style={{ height:3, background:'linear-gradient(90deg,#7c5cfc,#38bdf8,#14b8a6,#f97316)' }}/>

      {/* Header */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px 14px', background:'rgba(91,63,212,0.2)', borderBottom:'1px solid rgba(255,255,255,0.07)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ width:34, height:34, borderRadius:10, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:18, boxShadow:'0 2px 10px rgba(124,92,252,0.4)' }}>🤖</div>
          <div>
            <p style={{ color:'white', fontWeight:700, fontSize:13, margin:0 }}>JARVIS</p>
            <p style={{ color:sc.color, fontSize:10, margin:0, transition:'color 0.3s' }}>{sc.label}</p>
          </div>
        </div>
        <div style={{ display:'flex', gap:4 }}>
          <button onClick={()=>{soundClick();setTts(v=>!v);if(tts)stopSpeaking()}}
            style={{ background:'none', border:'none', cursor:'pointer', color:tts?'#2dd4bf':'rgba(255,255,255,0.3)', padding:5, display:'flex' }}>
            {tts ? <Volume2 size={14}/> : <VolumeX size={14}/>}
          </button>
          <button onClick={()=>{soundClick();stopAll();setOpen(false)}}
            style={{ background:'none', border:'none', cursor:'pointer', color:'rgba(255,255,255,0.4)', padding:5, display:'flex' }}>
            <X size={15}/>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div style={{ flex:1, overflowY:'auto', padding:'10px 12px', display:'flex', flexDirection:'column', gap:8, minHeight:130, maxHeight:310 }} className="ss">
        {messages.length === 0 && !errMsg && (
          <div style={{ textAlign:'center', padding:'14px 8px', color:'rgba(255,255,255,0.4)' }}>
            <div style={{ fontSize:38, marginBottom:8 }}>🤖</div>
            <p style={{ fontSize:12, margin:'0 0 4px', color:'rgba(255,255,255,0.7)', fontWeight:600 }}>Hi! I'm JARVIS</p>
            <p style={{ fontSize:11, margin:'0 0 14px' }}>Press 🎤 and ask me anything!</p>
            <div style={{ display:'flex', flexWrap:'wrap', gap:5, justifyContent:'center' }}>
              {['What is recursion?','Solve x²+5x+6=0','Write Python code','Explain AI','What is the speed of light?'].map((s,i)=>(
                <button key={i} onClick={()=>askJarvis(s)} style={{ fontSize:10, padding:'4px 10px', borderRadius:14, cursor:'pointer', background:'rgba(124,92,252,0.12)', border:'1px solid rgba(124,92,252,0.25)', color:'#c4b5fd' }}>{s}</button>
              ))}
            </div>
          </div>
        )}

        {/* Mic permission error */}
        {errMsg && (
          <div style={{ display:'flex', alignItems:'flex-start', gap:8, padding:'10px 12px', borderRadius:12, background:'rgba(249,115,22,0.12)', border:'1px solid rgba(249,115,22,0.3)' }}>
            <AlertCircle size={14} style={{ color:'#fb923c', flexShrink:0, marginTop:1 }}/>
            <p style={{ fontSize:11, color:'#fed7aa', margin:0, lineHeight:1.5 }}>{errMsg}</p>
          </div>
        )}

        {messages.map((m,i) => (
          <div key={m.id||i} style={{ display:'flex', justifyContent:m.role==='user'?'flex-end':'flex-start', gap:6, alignItems:'flex-end' }}>
            {m.role==='assistant' && <span style={{ fontSize:16, flexShrink:0 }}>🤖</span>}
            <div style={{
              maxWidth:'82%', padding:'8px 12px', fontSize:12, lineHeight:1.6,
              borderRadius:m.role==='user'?'14px 14px 4px 14px':'14px 14px 14px 4px',
              background:m.role==='user'?'linear-gradient(135deg,#5b3fd4,#7c5cfc)':'rgba(255,255,255,0.07)',
              border:m.role==='assistant'?'1px solid rgba(255,255,255,0.09)':'none',
              color:'rgba(255,255,255,0.92)',
            }}>
              {m.streaming && m.text==='' ? (
                <span style={{ display:'flex', alignItems:'center', gap:5, color:'rgba(255,255,255,0.4)' }}><Loader2 size={11} className="animate-spin"/>Thinking…</span>
              ) : m.text.length>380 ? m.text.slice(0,380)+'…' : m.text}
            </div>
          </div>
        ))}
        <div ref={bottomRef}/>
      </div>

      {/* Waveform + live transcript */}
      <div style={{ padding:'6px 14px 2px', borderTop:'1px solid rgba(255,255,255,0.06)' }}>
        <Wave active={status==='listening'||status==='speaking'} color={sc.wave}/>
        {liveText && (
          <p style={{ textAlign:'center', fontSize:10, color:'#a78bfa', fontStyle:'italic', margin:'4px 0 0', minHeight:14 }}>
            🗣 "{liveText}"
          </p>
        )}
        {!liveText && status==='listening' && (
          <p style={{ textAlign:'center', fontSize:10, color:'rgba(255,255,255,0.3)', margin:'4px 0 0' }}>Listening… speak clearly</p>
        )}
      </div>

      {/* Controls */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:14, padding:'10px 14px 14px' }}>
        {(status==='speaking'||status==='thinking') && (
          <button onClick={stopAll} style={{ width:38, height:38, borderRadius:'50%', border:'1px solid rgba(239,68,68,0.3)', background:'rgba(239,68,68,0.1)', cursor:'pointer', color:'#f87171', fontSize:16, display:'flex', alignItems:'center', justifyContent:'center' }}>⏹</button>
        )}

        {/* MAIN MIC */}
        <button
          onClick={() => { soundClick(); status==='listening' ? stopAll() : startListening() }}
          disabled={status==='thinking'}
          style={{
            width:62, height:62, borderRadius:'50%', border:'none', cursor:'pointer',
            background: status==='listening' ? 'linear-gradient(135deg,#ef4444,#b91c1c)' : 'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
            display:'flex', alignItems:'center', justifyContent:'center',
            boxShadow: status==='listening' ? '0 0 0 6px rgba(239,68,68,0.2),0 4px 20px rgba(239,68,68,0.5)' : '0 4px 20px rgba(124,92,252,0.55)',
            transition:'all 0.2s', opacity:status==='thinking'?0.5:1,
            animation: status==='listening' ? 'pulse-ring-red 1s ease-out infinite' : 'none',
          }}>
          {status==='thinking' ? <Loader2 size={24} color="white" className="animate-spin"/>
           : status==='listening' ? <MicOff size={24} color="white"/>
           : <Mic size={24} color="white"/>}
        </button>

        {messages.length>0 && (
          <button onClick={clearChat} style={{ width:38, height:38, borderRadius:'50%', border:'1px solid rgba(255,255,255,0.1)', background:'transparent', cursor:'pointer', color:'rgba(255,255,255,0.35)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:14 }}>✕</button>
        )}
      </div>

      <p style={{ textAlign:'center', fontSize:9, color:'rgba(255,255,255,0.2)', paddingBottom:10 }}>
        Chrome/Edge · Allow mic when prompted · Say "Hey JARVIS" for hands-free
      </p>
    </div>
  )
}
