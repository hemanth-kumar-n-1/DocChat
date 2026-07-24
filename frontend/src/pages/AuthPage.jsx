import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Mail, Lock, User, ChevronRight, Sun, Moon, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { soundClick, soundSuccess, soundError } from '../hooks/useSounds'

/* ── Animated background particles ─────────────────────────── */
function BgParticles() {
  return (
    <div style={{ position:'fixed', inset:0, pointerEvents:'none', zIndex:0, overflow:'hidden' }}>
      {/* Floating orbs */}
      {[
        { w:400, h:400, t:'-10%', l:'-5%',  c:'rgba(124,92,252,0.18)', d:8 },
        { w:300, h:300, t:'60%',  r:'-5%',  c:'rgba(56,189,248,0.14)', d:10 },
        { w:250, h:250, t:'30%',  l:'40%',  c:'rgba(20,184,166,0.10)', d:7 },
        { w:200, h:200, t:'80%',  l:'20%',  c:'rgba(236,72,153,0.08)', d:12 },
      ].map((o,i) => (
        <div key={i} style={{
          position:'absolute', width:o.w, height:o.h, borderRadius:'50%',
          background:`radial-gradient(circle,${o.c},transparent 70%)`,
          top:o.t, left:o.l, right:o.r,
          animation:`float ${o.d}s ease-in-out infinite ${i*1.5}s`,
          filter:'blur(1px)',
        }}/>
      ))}
      {/* Grid pattern */}
      <div style={{
        position:'absolute', inset:0,
        backgroundImage:'radial-gradient(circle at 1px 1px,rgba(255,255,255,0.035) 1px,transparent 0)',
        backgroundSize:'32px 32px',
      }}/>
      {/* Small floating dots */}
      {Array.from({length:20}).map((_,i) => (
        <div key={i} style={{
          position:'absolute',
          width: 2+(i%3),
          height: 2+(i%3),
          borderRadius:'50%',
          background: ['#7c5cfc','#38bdf8','#14b8a6','#ec4899'][i%4],
          left:`${5+(i*19)%88}%`,
          top:`${8+(i*31)%82}%`,
          opacity:0.2+((i%3)*0.1),
          animation:`float ${4+(i%5)}s ease-in-out infinite ${i*0.4}s`,
        }}/>
      ))}
    </div>
  )
}

/* ── Feature item ───────────────────────────────────────────── */
function Feature({ icon, title, desc, color }) {
  return (
    <div style={{ display:'flex', alignItems:'center', gap:12 }}>
      <div style={{
        width:38, height:38, borderRadius:11, flexShrink:0, fontSize:17,
        display:'flex', alignItems:'center', justifyContent:'center',
        background:`${color}20`, border:`1px solid ${color}35`,
      }}>{icon}</div>
      <div>
        <p style={{ fontSize:13, fontWeight:600, color:'rgba(255,255,255,0.9)', margin:0 }}>{title}</p>
        <p style={{ fontSize:11, color:'rgba(255,255,255,0.45)', margin:0, lineHeight:1.4 }}>{desc}</p>
      </div>
    </div>
  )
}

/* ── Input field ────────────────────────────────────────────── */
function Input({ icon, type='text', value, onChange, placeholder, rightEl, autoComplete }) {
  const [focus, setFocus] = useState(false)
  return (
    <div style={{
      display:'flex', alignItems:'center', gap:0, position:'relative',
      borderRadius:12, overflow:'hidden',
      border:`1px solid ${focus ? 'rgba(124,92,252,0.7)' : 'rgba(255,255,255,0.1)'}`,
      background:'rgba(255,255,255,0.06)',
      boxShadow: focus ? '0 0 0 3px rgba(124,92,252,0.15)' : 'none',
      transition:'all 0.2s',
    }}>
      <div style={{ padding:'0 12px', color:'rgba(255,255,255,0.35)', flexShrink:0, display:'flex' }}>{icon}</div>
      <input type={type} value={value} onChange={onChange} placeholder={placeholder}
        autoComplete={autoComplete}
        onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{
          flex:1, padding:'12px 12px 12px 0', background:'transparent', border:'none',
          outline:'none', fontSize:13, color:'rgba(255,255,255,0.9)',
        }}/>
      {rightEl && <div style={{ paddingRight:10, flexShrink:0 }}>{rightEl}</div>}
    </div>
  )
}

/* ── Social button ──────────────────────────────────────────── */
function SocialBtn({ icon, label, onClick }) {
  const [hov, setHov] = useState(false)
  return (
    <button onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)} onClick={onClick}
      style={{
        flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:7,
        padding:'10px 8px', borderRadius:10, cursor:'pointer', fontSize:12, fontWeight:500,
        background: hov ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
        border:`1px solid ${hov ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.1)'}`,
        color:'rgba(255,255,255,0.85)', transition:'all 0.15s',
        transform: hov ? 'translateY(-1px)' : 'none',
      }}>
      <span style={{ fontSize:16 }}>{icon}</span>
      <span>{label}</span>
    </button>
  )
}

export default function AuthPage() {
  const [tab, setTab]         = useState('signin')
  const [showPw, setShowPw]   = useState(false)
  const [showPw2, setShowPw2] = useState(false)
  const [loading, setLoading] = useState(false)
  const [forgot, setForgot]   = useState(false)
  const [forgotSent, setFS]   = useState(false)

  // Sign in
  const [email, setEmail] = useState('')
  const [pass, setPass]   = useState('')
  const [remember, setRem]= useState(false)
  const [forgotEmail, setFE] = useState('')

  // Sign up
  const [rName, setRN] = useState('')
  const [rUser, setRU] = useState('')
  const [rEmail, setRE]= useState('')
  const [rPass, setRP] = useState('')
  const [rRole, setRR] = useState('student')

  const { login, register, forgotPassword, googleLogin } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()

  const handleSignIn = async (e) => {
    e?.preventDefault()
    if (!email || !pass) { toast.error('Fill all fields.'); return }
    setLoading(true)
    try {
      await login(email, pass, remember)
      soundSuccess(); toast.success('Welcome back!'); navigate('/home')
    } catch (err) { soundError(); toast.error(err?.response?.data?.detail || 'Invalid credentials.') }
    finally { setLoading(false) }
  }

  const handleSignUp = async (e) => {
    e?.preventDefault()
    if (!rEmail || !rUser || !rPass) { toast.error('Fill required fields.'); return }
    setLoading(true)
    try {
      await register(rEmail, rUser, rPass, rName, rRole)
      soundSuccess(); toast.success('Account created! Welcome 🎉'); navigate('/home')
    } catch (err) { soundError(); toast.error(err?.response?.data?.detail || 'Registration failed.') }
    finally { setLoading(false) }
  }

  const handleForgot = async (e) => {
    e?.preventDefault()
    if (!forgotEmail) { toast.error('Enter your email.'); return }
    setLoading(true)
    try { await forgotPassword(forgotEmail); setFS(true) }
    catch { toast.error('Failed. Try again.') }
    finally { setLoading(false) }
  }

  const handleGoogle = async () => {
    soundClick()
    const mockEmail = window.prompt('Dev mode — enter email for Google mock login:')
    if (!mockEmail) return
    setLoading(true)
    try {
      await googleLogin(`mock:${mockEmail}:Google User:`)
      soundSuccess(); toast.success('Signed in with Google!'); navigate('/home')
    } catch (err) { soundError(); toast.error(err?.response?.data?.detail || 'Failed.') }
    finally { setLoading(false) }
  }

  const NAV_ICONS = [
    { icon:'🏠', label:'Home'     },
    { icon:'💬', label:'Chats'    },
    { icon:'📄', label:'Docs'     },
    { icon:'⚡', label:'JARVIS'   },
    { icon:'🔖', label:'Saves'    },
    { icon:'⚙️', label:'Settings'},
  ]

  return (
    <div style={{
      display:'flex', height:'100vh', overflow:'hidden', position:'relative',
      background:'linear-gradient(135deg,#0a0618 0%,#100d2e 35%,#060f1e 70%,#0a0618 100%)',
    }}>
      <BgParticles/>

      {/* ── Narrow icon sidebar ─────────────────────────── */}
      <div style={{
        width:64, display:'flex', flexDirection:'column', alignItems:'center',
        padding:'16px 0', gap:4, flexShrink:0, position:'relative', zIndex:10,
        background:'rgba(0,0,0,0.25)', borderRight:'1px solid rgba(255,255,255,0.06)',
        backdropFilter:'blur(20px)',
      }}>
        {/* Logo */}
        <div style={{
          width:38, height:38, borderRadius:12, marginBottom:10, flexShrink:0,
          background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
          display:'flex', alignItems:'center', justifyContent:'center',
          boxShadow:'0 4px 18px rgba(124,92,252,0.5)',
        }}>
          <span style={{ color:'white', fontWeight:900, fontSize:18 }}>D</span>
        </div>

        {NAV_ICONS.map((n,i) => (
          <div key={i} style={{
            width:52, padding:'8px 0', borderRadius:11, cursor:'default',
            display:'flex', flexDirection:'column', alignItems:'center', gap:3,
            background: i===0 ? 'rgba(124,92,252,0.2)' : 'transparent',
            border: `1px solid ${i===0 ? 'rgba(124,92,252,0.35)' : 'transparent'}`,
          }}>
            <span style={{ fontSize:16 }}>{n.icon}</span>
            <span style={{ fontSize:9, color: i===0 ? '#a78bfa' : 'rgba(255,255,255,0.3)' }}>{n.label}</span>
          </div>
        ))}

        <div style={{ flex:1 }}/>
        <button onClick={() => { soundClick(); toggle() }} style={{
          width:36, height:36, borderRadius:10, border:'1px solid rgba(255,255,255,0.1)',
          background:'transparent', cursor:'pointer', color:'rgba(255,255,255,0.5)',
          display:'flex', alignItems:'center', justifyContent:'center',
        }}>
          {theme==='dark' ? <Sun size={14}/> : <Moon size={14}/>}
        </button>
      </div>

      {/* ── Left marketing panel ──────────────────────────── */}
      <div style={{
        flex:1, overflow:'hidden', position:'relative', zIndex:10,
        display:'flex', flexDirection:'column', justifyContent:'space-between',
        padding:'40px 48px',
      }}>
        {/* Brand */}
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:28 }}>
            <div style={{
              width:42, height:42, borderRadius:12,
              background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
              display:'flex', alignItems:'center', justifyContent:'center',
              boxShadow:'0 4px 18px rgba(124,92,252,0.5)',
            }}>
              <span style={{ color:'white', fontWeight:900, fontSize:20 }}>D</span>
            </div>
            <span style={{ fontSize:22, fontWeight:800, color:'white' }}>DocChat</span>
          </div>

          {/* Badge */}
          <div style={{
            display:'inline-flex', alignItems:'center', gap:6,
            padding:'5px 14px', borderRadius:20, marginBottom:20,
            background:'rgba(124,92,252,0.15)', border:'1px solid rgba(124,92,252,0.35)',
          }}>
            <Sparkles size={12} style={{ color:'#facc15' }}/>
            <span style={{ fontSize:11, fontWeight:600, color:'#c4b5fd' }}>AI Powered Knowledge Assistant</span>
          </div>

          {/* Headline */}
          <h1 style={{ fontSize:42, fontWeight:900, lineHeight:1.12, margin:'0 0 8px', color:'white' }}>
            Chat with your<br/>documents.
          </h1>
          <h1 style={{ fontSize:42, fontWeight:900, lineHeight:1.12, margin:'0 0 18px' }}>
            Get{' '}
            <span style={{
              background:'linear-gradient(90deg,#a78bfa,#67e8f9,#34d399)',
              WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent',
              backgroundClip:'text',
            }}>instant answers.</span>
          </h1>
          <p style={{ fontSize:14, color:'rgba(255,255,255,0.5)', maxWidth:340, lineHeight:1.65, marginBottom:32 }}>
            Upload your PDFs, docs, and notes. Ask anything,
            get accurate answers with real source references.
          </p>

          {/* Features */}
          <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
            <Feature icon="🤖" color="#8b5cf6" title="AI Powered Chat"      desc="Intelligent answers from your documents"/>
            <Feature icon="📋" color="#3b82f6" title="Source References"    desc="Every answer cites the exact document source"/>
            <Feature icon="📁" color="#14b8a6" title="Multi-Format Support" desc="PDF, DOCX, TXT, PPTX and more"/>
            <Feature icon="🛡️" color="#f97316" title="Secure & Private"    desc="Your documents are encrypted and safe"/>
          </div>
        </div>

        {/* Bottom stats */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:16, marginTop:32 }}>
          {[
            { icon:'🛡️', t:'End-to-end encrypted', s:'Always protected' },
            { icon:'⚡', t:'Lightning fast',        s:'Answers in seconds' },
            { icon:'🌐', t:'Access anywhere',       s:'Web & mobile' },
            { icon:'👥', t:'10K+ students',         s:'Trust DocChat' },
          ].map((x,i) => (
            <div key={i} style={{ display:'flex', alignItems:'flex-start', gap:8 }}>
              <span style={{ fontSize:18, marginTop:1 }}>{x.icon}</span>
              <div>
                <p style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.75)', margin:0 }}>{x.t}</p>
                <p style={{ fontSize:10, color:'rgba(255,255,255,0.35)', margin:0 }}>{x.s}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Right auth panel ──────────────────────────────── */}
      <div style={{
        width:460, display:'flex', alignItems:'center', justifyContent:'center',
        padding:20, flexShrink:0, overflowY:'auto', position:'relative', zIndex:10,
      }}>
        <div style={{
          width:'100%', maxWidth:420, borderRadius:22,
          background:'rgba(255,255,255,0.05)',
          border:'1px solid rgba(255,255,255,0.12)',
          backdropFilter:'blur(32px)',
          boxShadow:'0 24px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.1)',
          overflow:'hidden',
        }}>
          {/* Panel header strip */}
          <div style={{
            height:4,
            background:'linear-gradient(90deg,#7c5cfc,#38bdf8,#14b8a6)',
          }}/>

          <div style={{ padding:'24px 28px 28px' }}>
            {/* Theme toggle */}
            <div style={{ display:'flex', justifyContent:'flex-end', marginBottom:16 }}>
              <button onClick={() => { soundClick(); toggle() }} style={{
                padding:6, borderRadius:8, border:'1px solid rgba(255,255,255,0.1)',
                background:'transparent', cursor:'pointer', color:'rgba(255,255,255,0.5)',
                display:'flex',
              }}>
                {theme==='dark' ? <Sun size={14}/> : <Moon size={14}/>}
              </button>
            </div>

            {forgot ? (
              /* ── Forgot Password ─────────────────────── */
              <div>
                <h2 style={{ fontSize:20, fontWeight:700, color:'white', margin:'0 0 4px' }}>
                  {forgotSent ? '📬 Check your email' : '🔑 Reset Password'}
                </h2>
                <p style={{ fontSize:12, color:'rgba(255,255,255,0.45)', margin:'0 0 22px', lineHeight:1.5 }}>
                  {forgotSent
                    ? 'Reset link sent! In dev mode, check the server console.'
                    : "Enter your email and we'll send a reset link."}
                </p>
                {!forgotSent && (
                  <form onSubmit={handleForgot} style={{ display:'flex', flexDirection:'column', gap:14 }}>
                    <Input icon={<Mail size={14}/>} type="email" value={forgotEmail}
                      onChange={e=>setFE(e.target.value)} placeholder="Enter your email"/>
                    <button type="submit" disabled={loading} style={{
                      padding:'13px', borderRadius:12, border:'none', cursor:'pointer',
                      background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
                      color:'white', fontSize:13, fontWeight:700,
                      boxShadow:'0 4px 16px rgba(124,92,252,0.4)',
                    }}>
                      {loading ? '⏳ Sending…' : 'Send Reset Link'}
                    </button>
                  </form>
                )}
                <button onClick={() => { setForgot(false); setFS(false) }} style={{
                  marginTop:14, fontSize:12, color:'#a78bfa', background:'none',
                  border:'none', cursor:'pointer', width:'100%', textAlign:'center',
                }}>← Back to Sign In</button>
              </div>
            ) : (
              <>
                {/* Header */}
                <div style={{ textAlign:'center', marginBottom:20 }}>
                  <h2 style={{ fontSize:20, fontWeight:700, color:'white', margin:'0 0 4px' }}>Welcome back 👋</h2>
                  <p style={{ fontSize:12, color:'rgba(255,255,255,0.4)', margin:0 }}>Sign in to continue to DocChat</p>
                </div>

                {/* Tabs */}
                <div style={{ display:'flex', borderBottom:'1px solid rgba(255,255,255,0.1)', marginBottom:22 }}>
                  {[['signin','Sign In'],['signup','Sign Up']].map(([t,l]) => (
                    <button key={t} onClick={() => { soundClick(); setTab(t) }} style={{
                      flex:1, paddingBottom:12, fontSize:13, fontWeight:600, cursor:'pointer',
                      background:'none', border:'none',
                      borderBottom:`2px solid ${tab===t ? '#7c5cfc' : 'transparent'}`,
                      color: tab===t ? '#a78bfa' : 'rgba(255,255,255,0.4)',
                      transition:'all 0.15s',
                    }}>{l}</button>
                  ))}
                </div>

                {/* Sign In */}
                {tab==='signin' && (
                  <form onSubmit={handleSignIn} style={{ display:'flex', flexDirection:'column', gap:14 }}>
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:6 }}>Email address</label>
                      <Input icon={<Mail size={14}/>} type="email" value={email}
                        onChange={e=>setEmail(e.target.value)} placeholder="Enter your email" autoComplete="email"/>
                    </div>
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:6 }}>Password</label>
                      <Input icon={<Lock size={14}/>} type={showPw?'text':'password'} value={pass}
                        onChange={e=>setPass(e.target.value)} placeholder="Enter your password"
                        autoComplete="current-password"
                        rightEl={
                          <button type="button" onClick={()=>setShowPw(v=>!v)} style={{ background:'none', border:'none', cursor:'pointer', color:'rgba(255,255,255,0.4)', padding:0, display:'flex' }}>
                            {showPw ? <EyeOff size={15}/> : <Eye size={15}/>}
                          </button>
                        }/>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                      <label style={{ display:'flex', alignItems:'center', gap:7, cursor:'pointer', fontSize:12, color:'rgba(255,255,255,0.5)' }}>
                        <input type="checkbox" checked={remember} onChange={e=>setRem(e.target.checked)}
                          style={{ width:13, height:13, accentColor:'#7c5cfc' }}/>
                        Remember me
                      </label>
                      <button type="button" onClick={() => { soundClick(); setForgot(true) }}
                        style={{ fontSize:12, fontWeight:600, color:'#a78bfa', background:'none', border:'none', cursor:'pointer' }}>
                        Forgot password?
                      </button>
                    </div>
                    <button type="submit" disabled={loading} style={{
                      padding:'13px', borderRadius:12, border:'none', cursor:'pointer',
                      background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
                      color:'white', fontSize:13, fontWeight:700,
                      display:'flex', alignItems:'center', justifyContent:'center', gap:7,
                      boxShadow:'0 4px 20px rgba(124,92,252,0.45)',
                      opacity: loading ? 0.7 : 1,
                    }}>
                      {loading ? '⏳ Signing in…' : <><span>Sign In</span><ChevronRight size={16}/></>}
                    </button>
                  </form>
                )}

                {/* Sign Up */}
                {tab==='signup' && (
                  <form onSubmit={handleSignUp} style={{ display:'flex', flexDirection:'column', gap:11 }}>
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:5 }}>Full Name</label>
                      <Input icon={<User size={14}/>} value={rName} onChange={e=>setRN(e.target.value)} placeholder="Hemanth Kumar N"/>
                    </div>
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:5 }}>Username <span style={{color:'#f87171'}}>*</span></label>
                      <Input icon={<span style={{fontSize:13,color:'rgba(255,255,255,0.35)'}}>@</span>} value={rUser} onChange={e=>setRU(e.target.value)} placeholder="username"/>
                    </div>
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:5 }}>Email <span style={{color:'#f87171'}}>*</span></label>
                      <Input icon={<Mail size={14}/>} type="email" value={rEmail} onChange={e=>setRE(e.target.value)} placeholder="Enter your email"/>
                    </div>
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:5 }}>Password <span style={{color:'#f87171'}}>*</span></label>
                      <Input icon={<Lock size={14}/>} type={showPw2?'text':'password'} value={rPass}
                        onChange={e=>setRP(e.target.value)} placeholder="Min 8 chars, 1 uppercase, 1 digit"
                        rightEl={
                          <button type="button" onClick={()=>setShowPw2(v=>!v)} style={{ background:'none', border:'none', cursor:'pointer', color:'rgba(255,255,255,0.4)', padding:0, display:'flex' }}>
                            {showPw2 ? <EyeOff size={15}/> : <Eye size={15}/>}
                          </button>
                        }/>
                    </div>
                    {/* Role */}
                    <div>
                      <label style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.5)', display:'block', marginBottom:5 }}>I am a</label>
                      <div style={{ display:'flex', gap:8 }}>
                        {['student','teacher','admin'].map(r => (
                          <button key={r} type="button" onClick={()=>setRR(r)} style={{
                            flex:1, padding:'8px', borderRadius:10, fontSize:12, fontWeight:600,
                            cursor:'pointer', textTransform:'capitalize',
                            background: rRole===r ? 'rgba(124,92,252,0.25)' : 'rgba(255,255,255,0.04)',
                            border:`1px solid ${rRole===r ? 'rgba(124,92,252,0.6)' : 'rgba(255,255,255,0.1)'}`,
                            color: rRole===r ? '#c4b5fd' : 'rgba(255,255,255,0.4)',
                            transition:'all 0.15s',
                          }}>{r}</button>
                        ))}
                      </div>
                    </div>
                    <button type="submit" disabled={loading} style={{
                      padding:'13px', borderRadius:12, border:'none', cursor:'pointer', marginTop:2,
                      background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
                      color:'white', fontSize:13, fontWeight:700,
                      display:'flex', alignItems:'center', justifyContent:'center', gap:7,
                      boxShadow:'0 4px 20px rgba(124,92,252,0.45)',
                      opacity: loading ? 0.7 : 1,
                    }}>
                      {loading ? '⏳ Creating…' : <><span>Create Account</span><ChevronRight size={16}/></>}
                    </button>
                  </form>
                )}

                {/* Social */}
                <div style={{ marginTop:20 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
                    <div style={{ flex:1, height:1, background:'rgba(255,255,255,0.1)' }}/>
                    <span style={{ fontSize:11, color:'rgba(255,255,255,0.3)' }}>or continue with</span>
                    <div style={{ flex:1, height:1, background:'rgba(255,255,255,0.1)' }}/>
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                    <SocialBtn icon="🇬" label="Google"    onClick={handleGoogle}/>
                    <SocialBtn icon="🤖" label="ChatGPT"  onClick={()=>toast('Coming soon!')}/>
                    <SocialBtn icon="💎" label="Gemini"   onClick={()=>toast('Coming soon!')}/>
                    <SocialBtn icon="🪟" label="Microsoft" onClick={()=>toast('Coming soon!')}/>
                  </div>
                </div>

                {/* Switch */}
                <p style={{ textAlign:'center', fontSize:12, color:'rgba(255,255,255,0.35)', marginTop:18, marginBottom:0 }}>
                  {tab==='signin'
                    ? <>Don't have an account?{' '}<button onClick={()=>{soundClick();setTab('signup')}} style={{fontWeight:700,color:'#a78bfa',background:'none',border:'none',cursor:'pointer'}}>Sign up</button></>
                    : <>Already have an account?{' '}<button onClick={()=>{soundClick();setTab('signin')}} style={{fontWeight:700,color:'#a78bfa',background:'none',border:'none',cursor:'pointer'}}>Sign in</button></>
                  }
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
