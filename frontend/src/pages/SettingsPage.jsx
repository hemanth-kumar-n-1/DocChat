import { useState } from 'react'
import { Sun, Moon, Volume2, VolumeX, Bell, Shield, Trash2, Zap, Palette, Globe, Key } from 'lucide-react'
import toast from 'react-hot-toast'
import { useTheme } from '../hooks/useTheme'
import { soundClick } from '../hooks/useSounds'

function Toggle({ value, onChange }) {
  return (
    <button onClick={() => { soundClick(); onChange(!value) }} style={{
      width:44, height:24, borderRadius:12, border:'none', cursor:'pointer', position:'relative',
      background: value ? 'linear-gradient(135deg,#5b3fd4,#7c5cfc)' : 'rgba(255,255,255,0.1)',
      transition:'all 0.2s',
      boxShadow: value ? '0 2px 8px rgba(124,92,252,0.4)' : 'none',
    }}>
      <span style={{
        position:'absolute', top:3, width:18, height:18, borderRadius:'50%',
        background:'white', transition:'all 0.2s',
        left: value ? 23 : 3,
        boxShadow:'0 1px 4px rgba(0,0,0,0.3)',
      }}/>
    </button>
  )
}

function SettingRow({ icon, title, desc, children, danger }) {
  return (
    <div style={{
      display:'flex', alignItems:'center', justifyContent:'space-between',
      padding:'14px 16px', borderRadius:14,
      background: danger ? 'rgba(239,68,68,0.05)' : 'rgba(255,255,255,0.03)',
      border:`1px solid ${danger ? 'rgba(239,68,68,0.2)' : 'rgba(255,255,255,0.07)'}`,
    }}>
      <div style={{ display:'flex', alignItems:'center', gap:12 }}>
        <div style={{
          width:34, height:34, borderRadius:10, display:'flex', alignItems:'center', justifyContent:'center',
          background: danger ? 'rgba(239,68,68,0.12)' : 'rgba(124,92,252,0.12)',
          border:`1px solid ${danger ? 'rgba(239,68,68,0.25)' : 'rgba(124,92,252,0.2)'}`,
          color: danger ? '#f87171' : '#a78bfa',
        }}>{icon}</div>
        <div>
          <p style={{ fontSize:13, fontWeight:600, color: danger ? '#f87171' : 'rgba(255,255,255,0.85)', margin:0 }}>{title}</p>
          <p style={{ fontSize:11, color:'rgba(255,255,255,0.35)', margin:'2px 0 0' }}>{desc}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

export default function SettingsPage() {
  const { theme, toggle } = useTheme()
  const [sounds,  setSounds]  = useState(true)
  const [notifs,  setNotifs]  = useState(true)
  const [stream,  setStream]  = useState(true)
  const [wakew,   setWakew]   = useState(false)

  return (
    <div style={{ height:'100%', overflowY:'auto', padding:'28px' }} className="ss">
      <div style={{ maxWidth:600, margin:'0 auto', display:'flex', flexDirection:'column', gap:24 }}>

        {/* Header */}
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <div style={{ width:34, height:34, borderRadius:10, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Zap size={16} color="white"/>
          </div>
          <div>
            <h1 style={{ fontSize:20, fontWeight:800, margin:0, background:'linear-gradient(90deg,#a78bfa,#67e8f9)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>Settings</h1>
            <p style={{ fontSize:11, color:'rgba(255,255,255,0.35)', margin:0 }}>Customize your experience</p>
          </div>
        </div>

        {/* Appearance */}
        <section>
          <p style={{ fontSize:10, fontWeight:600, color:'rgba(255,255,255,0.3)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>Appearance</p>
          <div style={{ display:'flex', gap:10 }}>
            {[
              { t:'dark',  label:'Dark Mode',  icon:<Moon size={18}/>,  sub:'Easy on eyes', c:'#7c5cfc' },
              { t:'light', label:'Light Mode', icon:<Sun size={18}/>,   sub:'Bright & clean', c:'#f59e0b' },
            ].map(opt => (
              <button key={opt.t} onClick={() => { soundClick(); if(theme!==opt.t) toggle() }} style={{
                flex:1, padding:'16px', borderRadius:14, cursor:'pointer',
                display:'flex', flexDirection:'column', alignItems:'flex-start', gap:8,
                background: theme===opt.t ? `${opt.c}15` : 'rgba(255,255,255,0.03)',
                border:`1px solid ${theme===opt.t ? opt.c+'50' : 'rgba(255,255,255,0.07)'}`,
                boxShadow: theme===opt.t ? `0 4px 16px ${opt.c}25` : 'none',
                transition:'all 0.2s',
              }}>
                <div style={{ color: theme===opt.t ? opt.c : 'rgba(255,255,255,0.4)' }}>{opt.icon}</div>
                <div style={{ textAlign:'left' }}>
                  <p style={{ fontSize:12, fontWeight:600, color: theme===opt.t ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)', margin:0 }}>{opt.label}</p>
                  <p style={{ fontSize:10, color:'rgba(255,255,255,0.3)', margin:0 }}>{opt.sub}</p>
                </div>
                {theme===opt.t && <span style={{ fontSize:9, padding:'2px 7px', borderRadius:20, background:`${opt.c}25`, color:opt.c, border:`1px solid ${opt.c}40` }}>Active</span>}
              </button>
            ))}
          </div>
        </section>

        {/* Preferences */}
        <section>
          <p style={{ fontSize:10, fontWeight:600, color:'rgba(255,255,255,0.3)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>Preferences</p>
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            <SettingRow icon={<Volume2 size={15}/>} title="Sound Effects" desc="Play sounds on messages and actions">
              <Toggle value={sounds} onChange={setSounds}/>
            </SettingRow>
            <SettingRow icon={<Bell size={15}/>} title="Notifications" desc="Show toast notifications">
              <Toggle value={notifs} onChange={setNotifs}/>
            </SettingRow>
            <SettingRow icon={<Zap size={15}/>} title="Streaming Responses" desc="Stream AI responses token by token">
              <Toggle value={stream} onChange={setStream}/>
            </SettingRow>
            <SettingRow icon={<Globe size={15}/>} title="Wake Word Mode" desc="Say 'Hey JARVIS' to activate voice assistant">
              <Toggle value={wakew} onChange={setWakew}/>
            </SettingRow>
          </div>
        </section>

        {/* API Keys section */}
        <section>
          <p style={{ fontSize:10, fontWeight:600, color:'rgba(255,255,255,0.3)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>AI Backends</p>
          <div style={{ borderRadius:14, padding:'14px 16px', background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)' }}>
            <p style={{ fontSize:12, color:'rgba(255,255,255,0.6)', margin:'0 0 10px' }}>
              Edit <code style={{ background:'rgba(124,92,252,0.15)', color:'#c4b5fd', padding:'1px 6px', borderRadius:5, fontSize:11 }}>backend/.env</code> to switch LLM / embedding backends:
            </p>
            {[
              { label:'LLM Backend',       key:'LLM_BACKEND',        val:'ollama (default) | openai | claude' },
              { label:'Embedding Backend', key:'EMBEDDING_BACKEND',  val:'sentence_transformers | openai' },
              { label:'Ollama Model',      key:'OLLAMA_MODEL',       val:'llama3.2' },
              { label:'YouTube API',       key:'YOUTUBE_API_KEY',    val:'Get free key at console.cloud.google.com' },
            ].map((r,i) => (
              <div key={i} style={{ display:'flex', gap:10, alignItems:'baseline', marginBottom:6 }}>
                <code style={{ fontSize:10, color:'#a78bfa', minWidth:160, flexShrink:0 }}>{r.key}</code>
                <span style={{ fontSize:10, color:'rgba(255,255,255,0.35)' }}>{r.val}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Danger zone */}
        <section>
          <p style={{ fontSize:10, fontWeight:600, color:'rgba(239,68,68,0.6)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10 }}>Danger Zone</p>
          <SettingRow icon={<Trash2 size={15}/>} title="Clear All Data" desc="Delete all chats, documents, and progress — cannot be undone" danger>
            <button onClick={() => { soundClick(); toast('This would clear all data. Connect to a confirmation modal before enabling.') }}
              style={{ padding:'7px 14px', borderRadius:9, border:'1px solid rgba(239,68,68,0.35)', background:'rgba(239,68,68,0.1)', color:'#f87171', fontSize:11, fontWeight:600, cursor:'pointer' }}>
              Clear Data
            </button>
          </SettingRow>
        </section>

        <div style={{ height:20 }}/>
      </div>
    </div>
  )
}
