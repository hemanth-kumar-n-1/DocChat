import { useState } from 'react'
import { Bookmark, BookOpen, MessageSquare, Star, Plus, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { soundClick } from '../hooks/useSounds'

const SAMPLE = [
  { id:1, type:'chat',  title:'Explain Recursion in Java',           time:'2h ago',  color:'#7c5cfc' },
  { id:2, type:'doc',   title:'Data Structures Complete Notes.pdf',  time:'1d ago',  color:'#3b82f6' },
  { id:3, type:'chat',  title:'Machine Learning Fundamentals',       time:'2d ago',  color:'#14b8a6' },
  { id:4, type:'doc',   title:'Operating System Unit 1 - Notes',     time:'3d ago',  color:'#f97316' },
]

export default function BookmarksPage() {
  const navigate   = useNavigate()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const items = SAMPLE.filter(x =>
    (filter === 'all' || x.type === filter) &&
    x.title.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div style={{ height:'100%', overflowY:'auto', padding:'28px' }} className="ss">
      <div style={{ maxWidth:700, margin:'0 auto', display:'flex', flexDirection:'column', gap:22 }}>

        {/* Header */}
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <div style={{ width:34, height:34, borderRadius:10, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Bookmark size={16} color="white"/>
          </div>
          <div>
            <h1 style={{ fontSize:20, fontWeight:800, margin:0, background:'linear-gradient(90deg,#a78bfa,#67e8f9)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>Bookmarks</h1>
            <p style={{ fontSize:11, color:'rgba(255,255,255,0.35)', margin:0 }}>Your saved chats and documents</p>
          </div>
        </div>

        {/* Search + filter */}
        <div style={{ display:'flex', gap:10 }}>
          <div style={{ flex:1, position:'relative' }}>
            <Search size={13} style={{ position:'absolute', left:11, top:'50%', transform:'translateY(-50%)', color:'rgba(255,255,255,0.3)' }}/>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search bookmarks…"
              style={{ width:'100%', boxSizing:'border-box', padding:'9px 12px 9px 32px', borderRadius:11, background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', color:'rgba(255,255,255,0.8)', fontSize:12, outline:'none' }}/>
          </div>
          {['all','chat','doc'].map(f => (
            <button key={f} onClick={()=>setFilter(f)} style={{
              padding:'8px 14px', borderRadius:10, fontSize:11, fontWeight:600,
              cursor:'pointer', border:'1px solid',
              background: filter===f ? 'rgba(124,92,252,0.15)' : 'transparent',
              borderColor: filter===f ? 'rgba(124,92,252,0.4)' : 'rgba(255,255,255,0.08)',
              color: filter===f ? '#a78bfa' : 'rgba(255,255,255,0.4)',
              textTransform:'capitalize',
            }}>{f}</button>
          ))}
        </div>

        {/* Items */}
        {items.length === 0 ? (
          <div style={{ textAlign:'center', padding:'48px 0' }}>
            <div style={{ fontSize:40, marginBottom:10 }}>🔖</div>
            <p style={{ fontSize:13, color:'rgba(255,255,255,0.5)', margin:'0 0 4px' }}>No bookmarks yet</p>
            <p style={{ fontSize:11, color:'rgba(255,255,255,0.25)', margin:'0 0 16px' }}>Bookmark chats and documents to find them here</p>
            <button onClick={() => { soundClick(); navigate('/chat') }} style={{
              padding:'8px 20px', borderRadius:10, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)',
              border:'none', color:'white', fontSize:12, fontWeight:600, cursor:'pointer',
            }}>Start a Chat</button>
          </div>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {items.map(item => (
              <div key={item.id} onClick={() => { soundClick(); navigate(item.type==='chat'?'/chat':'/upload') }}
                style={{
                  display:'flex', alignItems:'center', gap:12, padding:'14px 16px',
                  borderRadius:14, cursor:'pointer',
                  background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)',
                  transition:'all 0.18s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background=`${item.color}10`; e.currentTarget.style.borderColor=`${item.color}35` }}
                onMouseLeave={e => { e.currentTarget.style.background='rgba(255,255,255,0.03)'; e.currentTarget.style.borderColor='rgba(255,255,255,0.07)' }}>
                <div style={{ width:36, height:36, borderRadius:10, background:`${item.color}18`, border:`1px solid ${item.color}30`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                  {item.type==='chat' ? <MessageSquare size={16} style={{color:item.color}}/> : <BookOpen size={16} style={{color:item.color}}/>}
                </div>
                <div style={{ flex:1, minWidth:0 }}>
                  <p style={{ fontSize:12, fontWeight:600, color:'rgba(255,255,255,0.85)', margin:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{item.title}</p>
                  <p style={{ fontSize:10, color:'rgba(255,255,255,0.3)', margin:'3px 0 0' }}>{item.type === 'chat' ? 'Chat' : 'Document'} · {item.time}</p>
                </div>
                <Star size={13} style={{ color:'rgba(255,255,255,0.2)', flexShrink:0 }}/>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
