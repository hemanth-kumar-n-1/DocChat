import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Send, Bell, ChevronDown, ArrowRight, Zap, BookOpen,
         Brain, Code2, Mic, Paperclip, Sparkles, TrendingUp, Clock,
         FileText, MessageSquare, Target, Star, MoreHorizontal } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useChatHistory } from '../hooks/useChatHistory'
import { jarvisLearning, listDocuments } from '../api/client'
import { soundClick } from '../hooks/useSounds'

/* ── Animated floating particles ──────────────────────────────── */
function Particles() {
  return (
    <div style={{ position:'absolute', inset:0, overflow:'hidden', pointerEvents:'none', zIndex:0 }}>
      {Array.from({length:18}).map((_,i) => (
        <div key={i} style={{
          position:'absolute',
          width: 3 + (i%3)*2,
          height: 3 + (i%3)*2,
          borderRadius:'50%',
          background: i%3===0 ? '#7c5cfc' : i%3===1 ? '#38bdf8' : '#14b8a6',
          left: `${5 + (i*17)%90}%`,
          top: `${10 + (i*23)%80}%`,
          opacity: 0.15 + (i%4)*0.08,
          animation: `float ${3 + (i%4)}s ease-in-out infinite ${i*0.3}s`,
        }}/>
      ))}
    </div>
  )
}

/* ── Stat card ─────────────────────────────────────────────────── */
function StatCard({ icon, label, value, color, glow }) {
  return (
    <div style={{
      borderRadius:16, padding:'16px 18px', position:'relative', overflow:'hidden',
      background:`linear-gradient(135deg,${color}18,${color}08)`,
      border:`1px solid ${color}30`,
      boxShadow: glow ? `0 0 20px ${color}20` : 'none',
    }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:8 }}>
        <div style={{
          width:34, height:34, borderRadius:10,
          background:`${color}20`, border:`1px solid ${color}30`,
          display:'flex', alignItems:'center', justifyContent:'center',
          color, fontSize:16,
        }}>{icon}</div>
      </div>
      <p style={{ fontSize:22, fontWeight:800, color:'var(--text)', margin:0 }}>{value}</p>
      <p style={{ fontSize:11, color:'var(--text2)', margin:'2px 0 0' }}>{label}</p>
    </div>
  )
}

/* ── Feature pill ──────────────────────────────────────────────── */
function FeaturePill({ icon, label, onClick }) {
  const [hov, setHov] = useState(false)
  return (
    <button onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      onClick={onClick}
      style={{
        display:'flex', alignItems:'center', gap:8,
        padding:'10px 16px', borderRadius:50, cursor:'pointer',
        background: hov ? 'rgba(124,92,252,0.15)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${hov ? 'rgba(124,92,252,0.5)' : 'rgba(255,255,255,0.08)'}`,
        color:'var(--text)', fontSize:12, fontWeight:500,
        transition:'all 0.2s', transform: hov ? 'translateY(-1px)' : 'none',
        boxShadow: hov ? '0 4px 16px rgba(124,92,252,0.2)' : 'none',
      }}>
      <span style={{ fontSize:15 }}>{icon}</span>
      <span>{label}</span>
    </button>
  )
}

/* ── Continue Learning card ────────────────────────────────────── */
function LearnCard({ doc, onClick }) {
  const [hov, setHov] = useState(false)
  const ext = doc.filename?.split('.').pop()?.toLowerCase()
  const icons = { pdf:'📕', docx:'📘', txt:'📄', pptx:'📙', xlsx:'📗' }
  const icon = icons[ext] || '📄'
  const pct = doc.progress_pct || 0
  return (
    <div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      onClick={onClick} style={{
        borderRadius:16, padding:14, cursor:'pointer',
        background: hov ? `${doc.color}12` : 'rgba(255,255,255,0.03)',
        border: `1px solid ${hov ? doc.color+'50' : 'rgba(255,255,255,0.07)'}`,
        transition:'all 0.22s',
        transform: hov ? 'translateY(-3px)' : 'none',
        boxShadow: hov ? `0 8px 24px ${doc.color}25` : 'none',
        position:'relative', overflow:'hidden',
      }}>
      {/* Glow top */}
      <div style={{
        position:'absolute', top:-20, right:-20, width:60, height:60, borderRadius:'50%',
        background:`radial-gradient(circle,${doc.color}30,transparent 70%)`,
        pointerEvents:'none',
      }}/>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:8 }}>
        <span style={{ fontSize:26 }}>{icon}</span>
        <button style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text3)', padding:2 }}>
          <MoreHorizontal size={13}/>
        </button>
      </div>
      <p style={{ fontSize:11, fontWeight:600, color:'var(--text)', margin:'0 0 2px', lineHeight:1.3 }}>
        {doc.filename.replace(/\.[^.]+$/, '')}
      </p>
      <p style={{ fontSize:10, color:doc.color, margin:'0 0 10px' }}>{doc.subject}</p>
      <div style={{ height:4, background:'rgba(255,255,255,0.06)', borderRadius:4, marginBottom:6, overflow:'hidden' }}>
        <div style={{
          height:'100%', width:`${pct}%`, borderRadius:4,
          background:`linear-gradient(90deg,${doc.color},${doc.color}99)`,
          boxShadow:`0 0 6px ${doc.color}`,
        }}/>
      </div>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <span style={{ fontSize:10, fontWeight:700, color:doc.color }}>{pct}%</span>
        <span style={{ fontSize:9, color:'var(--text3)' }}>{doc.last_accessed}</span>
      </div>
    </div>
  )
}

/* ── Recent chat row ───────────────────────────────────────────── */
function ChatRow({ title, time, onClick }) {
  const [hov, setHov] = useState(false)
  return (
    <button onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      onClick={onClick} style={{
        width:'100%', display:'flex', alignItems:'center', gap:10,
        padding:'10px 14px', borderRadius:12, cursor:'pointer',
        background: hov ? 'rgba(124,92,252,0.08)' : 'transparent',
        border: `1px solid ${hov ? 'rgba(124,92,252,0.3)' : 'rgba(255,255,255,0.06)'}`,
        transition:'all 0.15s', textAlign:'left',
      }}>
      <div style={{
        width:28, height:28, borderRadius:8, flexShrink:0,
        background:'rgba(124,92,252,0.15)', border:'1px solid rgba(124,92,252,0.2)',
        display:'flex', alignItems:'center', justifyContent:'center', fontSize:13,
      }}>💬</div>
      <span style={{ flex:1, fontSize:11, color:'var(--text2)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
        {title}
      </span>
      <span style={{ fontSize:9, color:'var(--text3)', flexShrink:0 }}>{time}</span>
    </button>
  )
}

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good Morning'
  if (h < 17) return 'Good Afternoon'
  return 'Good Evening'
}

const QUICK_ACTIONS = [
  { icon:'💡', label:'Explain a concept' },
  { icon:'📄', label:'Summarize PDF' },
  { icon:'❓', label:'Generate Quiz' },
  { icon:'💻', label:'Code Helper' },
  { icon:'📝', label:'Revision Notes' },
  { icon:'🗺️', label:'Study Roadmap' },
  { icon:'🃏', label:'Flashcards' },
  { icon:'🔍', label:'Research Hub' },
]

const TOOLS = [
  { icon:'📄', label:'Summarize',   color:'#3b82f6', route:'/jarvis', tool:'summarize' },
  { icon:'🃏', label:'Flashcards',  color:'#8b5cf6', route:'/jarvis', tool:'flashcards' },
  { icon:'❓', label:'Quiz Me',     color:'#f97316', route:'/jarvis', tool:'quiz' },
  { icon:'📝', label:'Rev Notes',   color:'#22c55e', route:'/jarvis', tool:'notes' },
  { icon:'🗺️', label:'Roadmap',    color:'#ec4899', route:'/jarvis', tool:'roadmap' },
  { icon:'💡', label:'Explain',     color:'#eab308', route:'/jarvis', tool:'explain' },
]

export default function HomePage() {
  const { user }     = useAuth()
  const navigate     = useNavigate()
  const { sessions } = useChatHistory()
  const [query, setQuery]         = useState('')
  const [learningDocs, setDocs]   = useState([])
  const [recentDocs, setRecent]   = useState([])
  const inputRef = useRef(null)

  useEffect(() => {
    const load = async () => {
      try {
        const [l, d] = await Promise.all([jarvisLearning(), listDocuments()])
        setDocs(l.documents || [])
        setRecent((d.documents || []).filter(x => x.status === 'ready').slice(0, 4))
      } catch { /* silent */ }
    }
    load()

    // Ctrl+K focus search
    const handler = (e) => { if ((e.ctrlKey||e.metaKey) && e.key==='k') { e.preventDefault(); inputRef.current?.focus() } }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const name = user?.full_name?.split(' ')[0] || user?.username || 'there'
  const recentChats = sessions.filter(s => s.title !== 'New Chat').slice(0, 6)

  const goChat = (msg) => { soundClick(); navigate('/chat', { state: { initialMessage: msg } }) }
  const goJarvis = (tool) => { soundClick(); navigate('/jarvis', { state: { tool } }) }

  return (
    <div style={{ height:'100%', overflowY:'auto', background:'transparent' }} className="ss">

      {/* ── TOP BAR ────────────────────────────────────────── */}
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'18px 24px 0', position:'sticky', top:0, zIndex:10, background:'var(--bg)', borderBottom:'1px solid var(--border)', paddingBottom:14 }}>
        <div style={{ flex:1, position:'relative' }}>
          <Search size={14} style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'var(--text3)' }}/>
          <input ref={inputRef} value={query} onChange={e=>setQuery(e.target.value)}
            onKeyDown={e => { if(e.key==='Enter' && query.trim()) goChat(query) }}
            placeholder="Search or ask JARVIS anything…"
            style={{
              width:'100%', boxSizing:'border-box',
              padding:'10px 40px 10px 36px', borderRadius:12,
              background:'var(--bg3)', border:'1px solid var(--border)',
              color:'var(--text)', fontSize:13, outline:'none',
            }}/>
          <kbd style={{
            position:'absolute', right:10, top:'50%', transform:'translateY(-50%)',
            fontSize:9, padding:'2px 6px', borderRadius:6,
            background:'rgba(255,255,255,0.05)', border:'1px solid var(--border)',
            color:'var(--text3)',
          }}>⌘K</kbd>
        </div>
        <button style={{ position:'relative', padding:8, borderRadius:10, background:'var(--bg3)', border:'1px solid var(--border)', cursor:'pointer', color:'var(--text2)' }}>
          <Bell size={16}/>
          <span style={{ position:'absolute', top:6, right:6, width:7, height:7, borderRadius:'50%', background:'#ef4444', border:'1.5px solid var(--bg)' }}/>
        </button>
        <button onClick={() => navigate('/profile')} style={{
          display:'flex', alignItems:'center', gap:8, padding:'6px 12px',
          borderRadius:12, background:'var(--bg3)', border:'1px solid var(--border)', cursor:'pointer',
        }}>
          <div style={{
            width:28, height:28, borderRadius:8,
            background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
            display:'flex', alignItems:'center', justifyContent:'center',
            color:'white', fontSize:12, fontWeight:700,
          }}>{(name[0]||'U').toUpperCase()}</div>
          <div style={{ textAlign:'left' }}>
            <p style={{ fontSize:11, fontWeight:600, color:'var(--text)', margin:0 }}>{name}</p>
            <p style={{ fontSize:9, color:'var(--text2)', margin:0, textTransform:'capitalize' }}>{user?.role}</p>
          </div>
          <ChevronDown size={12} style={{ color:'var(--text3)' }}/>
        </button>
      </div>

      <div style={{ padding:'24px', display:'flex', flexDirection:'column', gap:24 }}>

        {/* ── HERO BANNER ──────────────────────────────────── */}
        <div style={{
          position:'relative', borderRadius:24, padding:'32px 32px 28px',
          background:'linear-gradient(135deg,#1e1060 0%,#2d1b69 40%,#1a2a5c 100%)',
          border:'1px solid rgba(124,92,252,0.3)',
          overflow:'hidden', boxShadow:'0 20px 60px rgba(0,0,0,0.5)',
        }}>
          <Particles/>
          {/* Glow blobs */}
          <div style={{ position:'absolute', top:-60, left:-60, width:200, height:200, borderRadius:'50%', background:'radial-gradient(circle,rgba(124,92,252,0.25),transparent 70%)', pointerEvents:'none' }}/>
          <div style={{ position:'absolute', bottom:-40, right:-40, width:180, height:180, borderRadius:'50%', background:'radial-gradient(circle,rgba(56,189,248,0.2),transparent 70%)', pointerEvents:'none' }}/>

          <div style={{ position:'relative', zIndex:1, display:'flex', alignItems:'center', gap:24 }}>
            <div style={{ flex:1 }}>
              <div style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'4px 12px', borderRadius:20, background:'rgba(124,92,252,0.2)', border:'1px solid rgba(124,92,252,0.4)', marginBottom:12 }}>
                <Sparkles size={11} style={{ color:'#facc15' }}/>
                <span style={{ fontSize:11, color:'#c4b5fd', fontWeight:600 }}>AI-Powered Study Assistant</span>
              </div>
              <h1 style={{ fontSize:28, fontWeight:900, color:'white', margin:'0 0 6px', lineHeight:1.2 }}>
                {greeting()}, <span style={{ background:'linear-gradient(90deg,#a78bfa,#38bdf8)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>{name}!</span> 👋
              </h1>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.6)', margin:'0 0 20px' }}>
                What do you want to learn today? JARVIS is ready.
              </p>

              {/* Smart input */}
              <div style={{
                display:'flex', alignItems:'center', gap:8,
                padding:'10px 12px', borderRadius:16,
                background:'rgba(255,255,255,0.08)', border:'1px solid rgba(255,255,255,0.15)',
                backdropFilter:'blur(12px)',
              }}>
                <Zap size={14} style={{ color:'#a78bfa', flexShrink:0 }}/>
                <input placeholder="Ask anything, or describe what you want to study…"
                  style={{ flex:1, background:'transparent', border:'none', outline:'none', fontSize:13, color:'white' }}
                  onFocus={() => navigate('/chat')}/>
                <div style={{ display:'flex', gap:6, flexShrink:0 }}>
                  <button onClick={() => navigate('/upload')} style={{ padding:'6px 8px', borderRadius:8, background:'rgba(255,255,255,0.1)', border:'none', cursor:'pointer', color:'rgba(255,255,255,0.7)', display:'flex', alignItems:'center' }}><Paperclip size={13}/></button>
                  <button style={{ padding:'6px 8px', borderRadius:8, background:'rgba(255,255,255,0.1)', border:'none', cursor:'pointer', color:'rgba(255,255,255,0.7)', display:'flex', alignItems:'center' }}><Mic size={13}/></button>
                  <button onClick={() => navigate('/chat')} style={{ padding:'6px 14px', borderRadius:8, background:'linear-gradient(135deg,#7c5cfc,#5b3fd4)', border:'none', cursor:'pointer', color:'white', display:'flex', alignItems:'center', gap:4, fontSize:12, fontWeight:600 }}><Send size={12}/>Ask</button>
                </div>
              </div>
            </div>

            {/* JARVIS bot */}
            <div style={{
              flexShrink:0, width:110, height:110, borderRadius:24,
              background:'rgba(124,92,252,0.15)', border:'1px solid rgba(124,92,252,0.3)',
              display:'flex', alignItems:'center', justifyContent:'center', fontSize:56,
              animation:'float 3s ease-in-out infinite',
              boxShadow:'0 0 30px rgba(124,92,252,0.3)',
            }}>🤖</div>
          </div>

          {/* Stats row */}
          <div style={{ position:'relative', zIndex:1, display:'flex', gap:12, marginTop:20, flexWrap:'wrap' }}>
            {[
              { label:'Documents', value: recentDocs.length || 0, icon:'📄', c:'#3b82f6' },
              { label:'Chats', value: sessions.length || 0, icon:'💬', c:'#8b5cf6' },
              { label:'Subjects', value: [...new Set(learningDocs.map(d=>d.subject))].length || 0, icon:'📚', c:'#14b8a6' },
              { label:'Progress', value: learningDocs.length ? Math.round(learningDocs.reduce((a,d)=>a+d.progress_pct,0)/learningDocs.length)+'%' : '0%', icon:'🎯', c:'#f97316' },
            ].map((s,i) => (
              <div key={i} style={{
                display:'flex', alignItems:'center', gap:8, padding:'8px 14px', borderRadius:12,
                background:'rgba(255,255,255,0.07)', border:`1px solid ${s.c}30`,
                flex:'1 1 auto', minWidth:100,
              }}>
                <span style={{ fontSize:18 }}>{s.icon}</span>
                <div>
                  <p style={{ fontSize:16, fontWeight:800, color:'white', margin:0 }}>{s.value}</p>
                  <p style={{ fontSize:9, color:'rgba(255,255,255,0.5)', margin:0 }}>{s.label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── QUICK ACTIONS ─────────────────────────────────── */}
        <div>
          <p style={{ fontSize:11, fontWeight:600, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>Quick Actions</p>
          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            {QUICK_ACTIONS.map((a,i) => (
              <FeaturePill key={i} icon={a.icon} label={a.label}
                onClick={() => goChat(`${a.label} from my study material`)}/>
            ))}
          </div>
        </div>

        {/* ── MAIN GRID ─────────────────────────────────────── */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 320px', gap:20 }}>

          {/* ── LEFT: Continue Learning ─────────────────────── */}
          <div style={{ gridColumn:'1/3' }}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <div style={{ width:28, height:28, borderRadius:8, background:'rgba(124,92,252,0.15)', border:'1px solid rgba(124,92,252,0.25)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <BookOpen size={14} style={{ color:'#a78bfa' }}/>
                </div>
                <span style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>Continue Learning</span>
                {learningDocs.length > 0 && (
                  <span style={{ fontSize:10, padding:'2px 8px', borderRadius:20, background:'rgba(124,92,252,0.15)', color:'#a78bfa', border:'1px solid rgba(124,92,252,0.25)' }}>
                    {learningDocs.length} docs
                  </span>
                )}
              </div>
              <button onClick={() => navigate('/jarvis')} style={{ display:'flex', alignItems:'center', gap:4, fontSize:11, color:'#a78bfa', background:'none', border:'none', cursor:'pointer' }}>
                View all <ArrowRight size={11}/>
              </button>
            </div>

            {learningDocs.length === 0 ? (
              <div style={{
                borderRadius:16, padding:32, textAlign:'center',
                background:'rgba(124,92,252,0.05)', border:'2px dashed rgba(124,92,252,0.2)',
              }}>
                <div style={{ fontSize:40, marginBottom:10 }}>📂</div>
                <p style={{ fontSize:13, fontWeight:600, color:'var(--text)', margin:'0 0 6px' }}>No study materials yet</p>
                <p style={{ fontSize:11, color:'var(--text2)', margin:'0 0 14px' }}>Upload your PDFs, notes or slides to get started</p>
                <button onClick={() => navigate('/upload')} style={{ padding:'8px 20px', borderRadius:10, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', border:'none', color:'white', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                  Upload Document
                </button>
              </div>
            ) : (
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:12 }}>
                {learningDocs.slice(0,4).map((d,i) => (
                  <LearnCard key={i} doc={d}
                    onClick={() => { soundClick(); navigate('/jarvis', { state: { document_id: d.document_id, filename: d.filename, subject: d.subject } }) }}/>
                ))}
              </div>
            )}
          </div>

          {/* ── RIGHT: JARVIS panel ──────────────────────────── */}
          <div>
            <div style={{ borderRadius:20, overflow:'hidden', border:'1px solid rgba(124,92,252,0.3)', boxShadow:'0 8px 32px rgba(124,92,252,0.15)' }}>
              {/* Header */}
              <div style={{
                padding:'16px 16px 12px',
                background:'linear-gradient(135deg,#2d1b69,#1e1060)',
                position:'relative', overflow:'hidden',
              }}>
                <div style={{ position:'absolute', top:-30, right:-30, width:100, height:100, borderRadius:'50%', background:'radial-gradient(circle,rgba(124,92,252,0.3),transparent 70%)', pointerEvents:'none' }}/>
                <div style={{ position:'relative', display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10 }}>
                  <span style={{ fontSize:13, fontWeight:700, color:'white' }}>JARVIS Assistant</span>
                  <span style={{ display:'flex', alignItems:'center', gap:4, fontSize:10, color:'#4ade80' }}>
                    <span style={{ width:6, height:6, borderRadius:'50%', background:'#4ade80', display:'inline-block', animation:'pulse .8s ease-in-out infinite alternate' }}/>
                    Online
                  </span>
                </div>
                {/* Waveform */}
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:2, height:32, marginBottom:8 }}>
                  {Array.from({length:22}).map((_,i) => (
                    <div key={i} style={{
                      width:3, borderRadius:3,
                      background:`linear-gradient(180deg,#a78bfa,#38bdf8)`,
                      height:`${8+Math.abs(Math.sin(i*0.7))*16}px`,
                      animation:`bdot ${0.8+(i%4)*0.15}s ease-in-out infinite ${i*0.05}s`,
                    }}/>
                  ))}
                </div>
                <p style={{ fontSize:10, textAlign:'center', color:'rgba(255,255,255,0.6)', margin:0 }}>
                  {learningDocs.length > 0 ? `Studying: ${learningDocs[0].subject}` : "How can I help you study?"}
                </p>
              </div>
              <div style={{ padding:12, background:'var(--bg2)' }}>
                <button onClick={() => navigate('/jarvis')} style={{
                  width:'100%', padding:'10px', borderRadius:10, border:'none', cursor:'pointer',
                  background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', color:'white',
                  fontSize:12, fontWeight:600, display:'flex', alignItems:'center', justifyContent:'center', gap:6,
                }}>
                  <Zap size={13}/> Open Study Tools
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* ── TOOLS + CHATS ROW ──────────────────────────────── */}
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>

          {/* Quick Tools */}
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12 }}>
              <div style={{ width:28, height:28, borderRadius:8, background:'rgba(20,184,166,0.15)', border:'1px solid rgba(20,184,166,0.25)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                <Brain size={14} style={{ color:'#2dd4bf' }}/>
              </div>
              <span style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>AI Study Tools</span>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8 }}>
              {TOOLS.map((t,i) => (
                <button key={i} onClick={() => goJarvis(t.tool)} style={{
                  padding:'12px 8px', borderRadius:12, cursor:'pointer',
                  background:`${t.color}10`, border:`1px solid ${t.color}25`,
                  display:'flex', flexDirection:'column', alignItems:'center', gap:5,
                  transition:'all 0.18s',
                }}>
                  <span style={{ fontSize:20 }}>{t.icon}</span>
                  <span style={{ fontSize:10, fontWeight:600, color:t.color }}>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Chats */}
          <div>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <div style={{ width:28, height:28, borderRadius:8, background:'rgba(56,189,248,0.15)', border:'1px solid rgba(56,189,248,0.25)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <MessageSquare size={14} style={{ color:'#38bdf8' }}/>
                </div>
                <span style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>Recent Chats</span>
              </div>
              <button onClick={() => navigate('/chat')} style={{ display:'flex', alignItems:'center', gap:3, fontSize:11, color:'#38bdf8', background:'none', border:'none', cursor:'pointer' }}>
                View all <ArrowRight size={11}/>
              </button>
            </div>
            {recentChats.length === 0 ? (
              <div style={{ textAlign:'center', padding:'20px 0' }}>
                <p style={{ fontSize:12, color:'var(--text2)', margin:'0 0 10px' }}>No chats yet</p>
                <button onClick={() => navigate('/chat')} style={{ padding:'7px 16px', borderRadius:8, background:'rgba(56,189,248,0.1)', border:'1px solid rgba(56,189,248,0.25)', color:'#38bdf8', fontSize:11, cursor:'pointer' }}>
                  Start chatting
                </button>
              </div>
            ) : (
              <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                {recentChats.slice(0,5).map((s,i) => (
                  <ChatRow key={i} title={s.title} time={new Date(s.updatedAt).toLocaleDateString()} onClick={() => navigate('/chat')}/>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── RECENT DOCUMENTS ──────────────────────────────── */}
        {recentDocs.length > 0 && (
          <div>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:12 }}>
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <div style={{ width:28, height:28, borderRadius:8, background:'rgba(249,115,22,0.15)', border:'1px solid rgba(249,115,22,0.25)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <FileText size={14} style={{ color:'#fb923c' }}/>
                </div>
                <span style={{ fontSize:14, fontWeight:700, color:'var(--text)' }}>Recent Documents</span>
              </div>
              <button onClick={() => navigate('/upload')} style={{ display:'flex', alignItems:'center', gap:3, fontSize:11, color:'#fb923c', background:'none', border:'none', cursor:'pointer' }}>
                View all <ArrowRight size={11}/>
              </button>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10 }}>
              {recentDocs.map((d,i) => {
                const ext = d.filename?.split('.').pop()?.toLowerCase()
                const icons = { pdf:'📕', docx:'📘', txt:'📄', pptx:'📙', xlsx:'📗' }
                const colors = ['#ef4444','#3b82f6','#f97316','#22c55e']
                const c = colors[i % colors.length]
                return (
                  <button key={i} onClick={() => navigate('/chat')} style={{
                    padding:14, borderRadius:14, cursor:'pointer', textAlign:'left',
                    background:`${c}08`, border:`1px solid ${c}20`, transition:'all 0.18s',
                  }}>
                    <span style={{ fontSize:24, display:'block', marginBottom:6 }}>{icons[ext]||'📄'}</span>
                    <p style={{ fontSize:11, fontWeight:600, color:'var(--text)', margin:'0 0 2px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.filename}</p>
                    <p style={{ fontSize:9, color:`${c}cc`, margin:0 }}>{d.chunk_count} chunks</p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Bottom padding */}
        <div style={{ height:24 }}/>
      </div>
    </div>
  )
}
