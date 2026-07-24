import { useState } from 'react'
import { NavLink, useNavigate, Outlet } from 'react-router-dom'
import {
  Home, MessageSquare, FileText, Zap, Bookmark, Settings,
  Sun, Moon, LogOut, BarChart2, BookOpen, User, ChevronDown,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { soundClick } from '../hooks/useSounds'

const NAV = [
  { to:'/home',      icon:Home,          label:'Home'      },
  { to:'/chat',      icon:MessageSquare, label:'Chats'     },
  { to:'/jarvis',    icon:Zap,           label:'JARVIS'    },
  { to:'/upload',    icon:FileText,      label:'Documents' },
  { to:'/resources', icon:BookOpen,      label:'Resources' },
  { to:'/evaluate',  icon:BarChart2,     label:'Evaluate'  },
  { to:'/bookmarks', icon:Bookmark,      label:'Bookmarks' },
  { to:'/settings',  icon:Settings,      label:'Settings'  },
]

export default function AppShell() {
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const initial = (user?.full_name?.[0] || user?.username?.[0] || 'U').toUpperCase()

  return (
    <div style={{ display:'flex', height:'100vh', overflow:'hidden' }}>

      {/* Sidebar */}
      <aside style={{
        width:64, display:'flex', flexDirection:'column', alignItems:'center',
        padding:'12px 0', gap:2, flexShrink:0,
        background:'var(--sidebar-bg)', borderRight:'1px solid var(--border)',
        zIndex:20,
      }}>
        {/* Logo */}
        <NavLink to="/home" style={{ marginBottom:10, flexShrink:0 }}>
          <div style={{
            width:38, height:38, borderRadius:11,
            background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
            display:'flex', alignItems:'center', justifyContent:'center',
            boxShadow:'0 4px 14px rgba(124,92,252,0.45)',
          }}>
            <Zap size={17} color="white"/>
          </div>
        </NavLink>

        {/* Nav */}
        {NAV.map(({ to, icon:Icon, label }) => (
          <NavLink key={to} to={to} onClick={() => soundClick()}
            style={({ isActive }) => ({
              width:52, padding:'8px 0', borderRadius:12, cursor:'pointer',
              display:'flex', flexDirection:'column', alignItems:'center', gap:3,
              border: isActive ? '1px solid rgba(124,92,252,0.35)' : '1px solid transparent',
              background: isActive ? 'rgba(124,92,252,0.15)' : 'transparent',
              color: isActive ? '#a78bfa' : 'var(--text3)',
              textDecoration:'none', transition:'all 0.15s',
            })}>
            {({ isActive }) => (
              <>
                <Icon size={17} color={isActive ? '#a78bfa' : 'var(--text3)'}/>
                <span style={{ fontSize:9 }}>{label}</span>
              </>
            )}
          </NavLink>
        ))}

        <div style={{ flex:1 }}/>

        {/* Theme */}
        <button onClick={() => { soundClick(); toggle() }} style={{
          width:38, height:38, borderRadius:10, border:'1px solid var(--border)',
          background:'transparent', cursor:'pointer', color:'var(--text2)',
          display:'flex', alignItems:'center', justifyContent:'center', marginBottom:6,
        }}>
          {theme==='dark' ? <Sun size={15}/> : <Moon size={15}/>}
        </button>

        {/* Avatar + popup */}
        <div style={{ position:'relative' }}>
          <button onClick={() => setMenu(v=>!v)} style={{
            width:36, height:36, borderRadius:10, border:'none', cursor:'pointer',
            background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
            color:'white', fontSize:13, fontWeight:700,
            display:'flex', alignItems:'center', justifyContent:'center',
          }}>{initial}</button>

          {menu && (
            <div style={{
              position:'absolute', bottom:44, left:0, width:180,
              borderRadius:14, zIndex:50,
              background:'var(--bg2)', border:'1px solid var(--border2)',
              boxShadow:'0 12px 40px rgba(0,0,0,0.5)',
              overflow:'hidden',
            }}>
              <div style={{ padding:'10px 12px', borderBottom:'1px solid var(--border)' }}>
                <p style={{ fontSize:11, fontWeight:600, color:'var(--text)', margin:0 }}>{user?.full_name||user?.username}</p>
                <p style={{ fontSize:10, color:'var(--text2)', margin:'2px 0 4px' }}>{user?.email}</p>
                <span style={{ fontSize:9, padding:'2px 7px', borderRadius:20, background:'rgba(124,92,252,0.15)', color:'#a78bfa', border:'1px solid rgba(124,92,252,0.25)', textTransform:'capitalize' }}>
                  {user?.role}
                </span>
              </div>
              {[
                { icon:<User size={12}/>, label:'Profile',  action:() => { navigate('/profile');  setMenu(false) } },
                { icon:<Settings size={12}/>, label:'Settings', action:() => { navigate('/settings'); setMenu(false) } },
              ].map((item,i) => (
                <button key={i} onClick={item.action} style={{
                  width:'100%', display:'flex', alignItems:'center', gap:8,
                  padding:'8px 12px', border:'none', background:'transparent',
                  cursor:'pointer', fontSize:11, color:'var(--text2)',
                  textAlign:'left',
                }}>
                  {item.icon} {item.label}
                </button>
              ))}
              <button onClick={() => { soundClick(); logout(); navigate('/auth') }} style={{
                width:'100%', display:'flex', alignItems:'center', gap:8,
                padding:'8px 12px', border:'none', background:'transparent',
                cursor:'pointer', fontSize:11, color:'#f87171', textAlign:'left',
                borderTop:'1px solid var(--border)',
              }}>
                <LogOut size={12}/> Sign Out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column', position:'relative' }}>
        <Outlet/>
      </main>
    </div>
  )
}
