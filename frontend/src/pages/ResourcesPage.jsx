import { useState } from 'react'
import { Search, BookOpen, Youtube, Globe, Loader2, ExternalLink, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { searchResources } from '../api/client'
import { soundClick, soundSuccess, soundError } from '../hooks/useSounds'

const TOPICS = ['Machine Learning','Data Structures','Operating Systems','Python Programming','Quantum Physics','World History','React.js','Neural Networks']

export default function ResourcesPage() {
  const [query, setQuery]     = useState('')
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)

  const handleSearch = async (q) => {
    const sq = (q || query).trim()
    if (!sq) return
    soundClick(); setLoading(true); setResults(null)
    try {
      const data = await searchResources(sq)
      setResults(data); soundSuccess()
    } catch (err) {
      soundError(); toast.error(err?.message || 'Search failed')
    } finally { setLoading(false) }
  }

  return (
    <div style={{ height:'100%', overflowY:'auto', padding:'28px' }} className="ss">
      <div style={{ maxWidth:900, margin:'0 auto', display:'flex', flexDirection:'column', gap:24 }}>

        {/* Header */}
        <div>
          <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:4 }}>
            <div style={{ width:36, height:36, borderRadius:11, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <BookOpen size={17} color="white"/>
            </div>
            <div>
              <h1 style={{ fontSize:22, fontWeight:800, margin:0, background:'linear-gradient(90deg,#a78bfa,#67e8f9)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>Learning Resources</h1>
              <p style={{ fontSize:11, color:'rgba(255,255,255,0.35)', margin:0 }}>Wikipedia · Web Search · YouTube — all in one</p>
            </div>
          </div>
        </div>

        {/* Search bar */}
        <form onSubmit={e=>{e.preventDefault();handleSearch()}} style={{ display:'flex', gap:10 }}>
          <div style={{ flex:1, position:'relative' }}>
            <Search size={14} style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'rgba(255,255,255,0.3)' }}/>
            <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search any topic — algorithms, history, physics…"
              style={{ width:'100%', boxSizing:'border-box', padding:'12px 14px 12px 36px', borderRadius:14, background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.1)', color:'rgba(255,255,255,0.9)', fontSize:13, outline:'none', transition:'all 0.2s' }}
              onFocus={e=>{e.target.style.borderColor='rgba(124,92,252,0.6)';e.target.style.boxShadow='0 0 0 3px rgba(124,92,252,0.12)'}}
              onBlur={e=>{e.target.style.borderColor='rgba(255,255,255,0.1)';e.target.style.boxShadow='none'}}/>
          </div>
          <button type="submit" disabled={!query.trim()||loading} style={{
            padding:'12px 22px', borderRadius:14, border:'none', cursor:'pointer',
            background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', color:'white', fontSize:13, fontWeight:600,
            display:'flex', alignItems:'center', gap:8, opacity:query.trim()?1:0.4, transition:'all 0.2s',
          }}>
            {loading ? <Loader2 size={15} className="animate-spin"/> : <Search size={15}/>}
            Search
          </button>
        </form>

        {/* Topic chips */}
        {!results && !loading && (
          <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
            <p style={{ width:'100%', fontSize:11, color:'rgba(255,255,255,0.35)', display:'flex', alignItems:'center', gap:5 }}>
              <Sparkles size={11} style={{color:'#facc15'}}/> Popular topics:
            </p>
            {TOPICS.map((t,i) => (
              <button key={i} onClick={()=>{setQuery(t);handleSearch(t)}} style={{
                padding:'6px 14px', borderRadius:20, fontSize:11, cursor:'pointer',
                background:'rgba(124,92,252,0.1)', border:'1px solid rgba(124,92,252,0.25)',
                color:'#c4b5fd', transition:'all 0.15s',
              }}>{t}</button>
            ))}
          </div>
        )}

        {/* Loading skeletons */}
        {loading && (
          <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
            {[220,160,180].map((h,i) => (
              <div key={i} style={{ height:h, borderRadius:16, background:'rgba(255,255,255,0.04)', animation:'shimmer 2s infinite linear', backgroundSize:'1000px 100%' }}/>
            ))}
          </div>
        )}

        {/* Results */}
        {results && !loading && (
          <div style={{ display:'flex', flexDirection:'column', gap:24 }}>

            {/* Wikipedia */}
            {results.wikipedia && (
              <section>
                <h2 style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.35)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:12, display:'flex', alignItems:'center', gap:6 }}>
                  <BookOpen size={12} style={{color:'#2dd4bf'}}/> Wikipedia
                </h2>
                <a href={results.wikipedia.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration:'none', display:'block' }}>
                  <div style={{
                    display:'flex', gap:16, padding:'18px 20px', borderRadius:16, cursor:'pointer',
                    background:'rgba(20,184,166,0.06)', border:'1px solid rgba(20,184,166,0.2)',
                    transition:'all 0.2s',
                  }}
                  onMouseEnter={e=>{e.currentTarget.style.background='rgba(20,184,166,0.1)';e.currentTarget.style.borderColor='rgba(20,184,166,0.4)'}}
                  onMouseLeave={e=>{e.currentTarget.style.background='rgba(20,184,166,0.06)';e.currentTarget.style.borderColor='rgba(20,184,166,0.2)'}}>
                    {results.wikipedia.image && <img src={results.wikipedia.image} alt="" style={{ width:72, height:72, borderRadius:10, objectFit:'cover', flexShrink:0 }}/>}
                    <div style={{ minWidth:0 }}>
                      <h3 style={{ fontSize:15, fontWeight:700, color:'rgba(255,255,255,0.9)', margin:'0 0 6px', display:'flex', alignItems:'center', gap:6 }}>
                        {results.wikipedia.title}
                        <ExternalLink size={12} style={{color:'#2dd4bf', flexShrink:0}}/>
                      </h3>
                      <p style={{ fontSize:12, color:'rgba(255,255,255,0.5)', margin:0, lineHeight:1.6 }}>{results.wikipedia.summary}</p>
                    </div>
                  </div>
                </a>
              </section>
            )}

            {/* Web results */}
            {results.web?.length > 0 && (
              <section>
                <h2 style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.35)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:12, display:'flex', alignItems:'center', gap:6 }}>
                  <Globe size={12} style={{color:'#fb923c'}}/> Web Results
                </h2>
                <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                  {results.web.map((r,i) => (
                    <a key={i} href={r.url||'#'} target="_blank" rel="noopener noreferrer" style={{ textDecoration:'none' }}>
                      <div style={{
                        padding:'14px 16px', borderRadius:13, cursor:'pointer',
                        background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)',
                        transition:'all 0.15s', display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:12,
                      }}
                      onMouseEnter={e=>{e.currentTarget.style.background='rgba(249,115,22,0.06)';e.currentTarget.style.borderColor='rgba(249,115,22,0.25)'}}
                      onMouseLeave={e=>{e.currentTarget.style.background='rgba(255,255,255,0.03)';e.currentTarget.style.borderColor='rgba(255,255,255,0.07)'}}>
                        <div style={{ minWidth:0 }}>
                          <p style={{ fontSize:12, fontWeight:600, color:'#67e8f9', margin:'0 0 4px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{r.title}</p>
                          <p style={{ fontSize:11, color:'rgba(255,255,255,0.4)', margin:0, lineHeight:1.5 }}>{r.snippet}</p>
                        </div>
                        {r.url && <ExternalLink size={12} style={{ color:'rgba(255,255,255,0.25)', flexShrink:0, marginTop:2 }}/>}
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            )}

            {/* YouTube */}
            {results.youtube?.length > 0 ? (
              <section>
                <h2 style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.35)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:12, display:'flex', alignItems:'center', gap:6 }}>
                  <Youtube size={12} style={{color:'#f87171'}}/> YouTube Educational Videos
                </h2>
                <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12 }}>
                  {results.youtube.map((v,i) => (
                    <a key={i} href={v.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration:'none' }}>
                      <div style={{
                        borderRadius:14, overflow:'hidden', cursor:'pointer',
                        background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)',
                        transition:'all 0.2s',
                      }}
                      onMouseEnter={e=>{e.currentTarget.style.transform='translateY(-3px)';e.currentTarget.style.boxShadow='0 8px 28px rgba(248,113,113,0.2)';e.currentTarget.style.borderColor='rgba(248,113,113,0.3)'}}
                      onMouseLeave={e=>{e.currentTarget.style.transform='none';e.currentTarget.style.boxShadow='none';e.currentTarget.style.borderColor='rgba(255,255,255,0.07)'}}>
                        {v.thumbnail && (
                          <div style={{ position:'relative' }}>
                            <img src={v.thumbnail} alt={v.title} style={{ width:'100%', aspectRatio:'16/9', objectFit:'cover', display:'block' }}/>
                            <div style={{ position:'absolute', inset:0, background:'rgba(0,0,0,0.2)', display:'flex', alignItems:'center', justifyContent:'center', opacity:0, transition:'opacity 0.2s' }}
                              onMouseEnter={e=>e.currentTarget.style.opacity='1'} onMouseLeave={e=>e.currentTarget.style.opacity='0'}>
                              <div style={{ width:44, height:44, borderRadius:'50%', background:'#ef4444', display:'flex', alignItems:'center', justifyContent:'center' }}>
                                <div style={{ width:0, height:0, borderLeft:'16px solid white', borderTop:'10px solid transparent', borderBottom:'10px solid transparent', marginLeft:4 }}/>
                              </div>
                            </div>
                          </div>
                        )}
                        <div style={{ padding:'10px 12px' }}>
                          <p style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.85)', margin:'0 0 3px', display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{v.title}</p>
                          <p style={{ fontSize:10, color:'rgba(255,255,255,0.35)', margin:0 }}>{v.channel}</p>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            ) : results.youtube !== undefined && (
              <section>
                <h2 style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.35)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:10, display:'flex', alignItems:'center', gap:6 }}>
                  <Youtube size={12} style={{color:'#f87171'}}/> YouTube
                </h2>
                <div style={{ padding:'14px 16px', borderRadius:12, background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)' }}>
                  <p style={{ fontSize:12, color:'rgba(255,255,255,0.4)', margin:'0 0 6px' }}>Add <code style={{ background:'rgba(124,92,252,0.15)', color:'#c4b5fd', padding:'1px 6px', borderRadius:5 }}>YOUTUBE_API_KEY</code> to <code style={{ background:'rgba(124,92,252,0.15)', color:'#c4b5fd', padding:'1px 6px', borderRadius:5 }}>backend/.env</code> to enable YouTube results.</p>
                  <a href="https://console.cloud.google.com" target="_blank" rel="noopener noreferrer" style={{ fontSize:11, color:'#67e8f9', textDecoration:'underline' }}>Get a free key at console.cloud.google.com →</a>
                </div>
              </section>
            )}

            {!results.wikipedia && !results.web?.length && !results.youtube?.length && (
              <div style={{ textAlign:'center', padding:'32px 0', color:'rgba(255,255,255,0.35)' }}>
                <div style={{ fontSize:36, marginBottom:10 }}>🔍</div>
                <p style={{ fontSize:13 }}>No results found for "{results.query}"</p>
              </div>
            )}
          </div>
        )}

        <div style={{ height:20 }}/>
      </div>
    </div>
  )
}
