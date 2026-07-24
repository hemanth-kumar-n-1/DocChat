import { useState, useEffect, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import toast from 'react-hot-toast'
import { Zap, BookOpen, Layers, HelpCircle, FileText, Map, ChevronRight, ArrowLeft, Loader2, RotateCcw, CheckCircle, XCircle } from 'lucide-react'
import {
  jarvisLearning, jarvisSummarize, jarvisFlashcards, jarvisQuiz,
  jarvisNotes, jarvisRoadmap, jarvisExplain, listDocuments, extractErrorMessage
} from '../api/client'
import { soundSuccess, soundError, soundClick } from '../hooks/useSounds'

const TOOLS = [
  { id:'summarize',  icon:'📄', label:'Summarize',    desc:'Chapter & topic summaries',        color:'#3b82f6' },
  { id:'flashcards', icon:'🃏', label:'Flashcards',   desc:'Study Q&A cards',                  color:'#8b5cf6' },
  { id:'quiz',       icon:'❓', label:'Quiz Me',      desc:'MCQ practice questions',           color:'#f97316' },
  { id:'notes',      icon:'📝', label:'Revision Notes', desc:'Exam-ready condensed notes',    color:'#22c55e' },
  { id:'roadmap',    icon:'🗺️', label:'Roadmap',     desc:'Week-by-week study plan',          color:'#ec4899' },
  { id:'explain',    icon:'💡', label:'Explain',      desc:'Concept explanation',              color:'#eab308' },
]

function DocCard({ doc, selected, onClick }) {
  const ext = doc.filename?.split('.').pop()?.toLowerCase()
  const icons = { pdf:'📕', docx:'📘', txt:'📄', pptx:'📙', xlsx:'📗' }
  return (
    <button onClick={onClick}
      className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl transition-all text-left border"
      style={{
        background: selected ? 'rgba(124,92,252,0.15)' : 'var(--bg3)',
        borderColor: selected ? 'var(--accent)' : 'var(--border)',
        color: 'var(--text)',
      }}>
      <span className="text-xl shrink-0">{icons[ext] || '📄'}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold truncate">{doc.filename}</p>
        <p className="text-xs" style={{color:'var(--text2)'}}>{doc.subject || doc.chunk_count + ' chunks'}</p>
      </div>
      {selected && <CheckCircle size={13} style={{color:'var(--accent2)', flexShrink:0}} />}
    </button>
  )
}

function FlashcardDeck({ cards }) {
  const [idx, setIdx]     = useState(0)
  const [flipped, setFlip] = useState(false)
  const [known, setKnown]  = useState(new Set())

  if (!cards || cards.length === 0) return <p style={{color:'var(--text2)', fontSize:13}}>No flashcards generated.</p>

  const card = cards[idx]
  const total = cards.length

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs" style={{color:'var(--text2)'}}>
        <span>{idx+1} / {total}</span>
        <span>{known.size} known · {total - known.size} remaining</span>
      </div>

      {/* Card */}
      <div onClick={() => setFlip(v=>!v)} className="cursor-pointer rounded-2xl p-6 min-h-[180px] flex flex-col items-center justify-center text-center border transition-all"
           style={{background: flipped ? 'rgba(124,92,252,0.12)' : 'var(--bg3)', borderColor: flipped ? 'var(--accent)' : 'var(--border)'}}>
        <p className="text-xs mb-3" style={{color:'var(--text3)'}}>
          {flipped ? '✅ Answer' : '❓ Question — click to reveal'}
        </p>
        <p className="text-sm font-medium leading-relaxed" style={{color:'var(--text)'}}>
          {flipped ? card.a : card.q}
        </p>
        {card.topic && <span className="mt-3 text-xs px-2 py-0.5 rounded-full" style={{background:'rgba(124,92,252,0.15)',color:'var(--accent2)'}}>{card.topic}</span>}
      </div>

      {/* Controls */}
      <div className="flex gap-2">
        <button onClick={() => { setIdx(i=>Math.max(0,i-1)); setFlip(false) }} disabled={idx===0}
          className="flex-1 py-2 rounded-xl text-xs font-medium disabled:opacity-30 border border-[var(--border)] hover:bg-white/5 transition-all" style={{color:'var(--text2)'}}>
          ← Prev
        </button>
        {flipped && (
          <>
            <button onClick={() => { setKnown(k => { const n=new Set(k); n.has(idx)?n.delete(idx):n.add(idx); return n }); setFlip(false); setIdx(i=>Math.min(total-1,i+1)) }}
              className="px-4 py-2 rounded-xl text-xs font-medium border transition-all"
              style={{background: known.has(idx)?'rgba(34,197,94,0.15)':'transparent', borderColor: known.has(idx)?'#22c55e':'var(--border)', color: known.has(idx)?'#22c55e':'var(--text2)'}}>
              {known.has(idx)?'✓ Known':'Mark Known'}
            </button>
          </>
        )}
        <button onClick={() => { setIdx(i=>Math.min(total-1,i+1)); setFlip(false) }} disabled={idx===total-1}
          className="flex-1 py-2 rounded-xl text-xs font-medium disabled:opacity-30 border border-[var(--border)] hover:bg-white/5 transition-all" style={{color:'var(--text2)'}}>
          Next →
        </button>
      </div>
      <button onClick={() => { setIdx(0); setFlip(false); setKnown(new Set()) }}
        className="w-full py-2 rounded-xl text-xs" style={{color:'var(--text3)'}}>↺ Restart</button>
    </div>
  )
}

function QuizGame({ questions }) {
  const [qi, setQi]         = useState(0)
  const [selected, setSel]  = useState(null)
  const [score, setScore]   = useState(0)
  const [done, setDone]     = useState(false)

  if (!questions || questions.length === 0) return <p style={{color:'var(--text2)',fontSize:13}}>No questions generated.</p>
  if (done) return (
    <div className="text-center space-y-4 py-6">
      <div className="text-5xl">{score === questions.length ? '🎉' : score >= questions.length/2 ? '👍' : '📚'}</div>
      <h3 className="text-lg font-bold" style={{color:'var(--text)'}}>Quiz Complete!</h3>
      <p style={{color:'var(--text2)'}}>You scored <strong style={{color:'var(--accent2)'}}>{score} / {questions.length}</strong></p>
      <button onClick={() => { setQi(0); setSel(null); setScore(0); setDone(false) }}
        className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white"
        style={{background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)'}}>
        Try Again
      </button>
    </div>
  )

  const q = questions[qi]
  const answered = selected !== null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs" style={{color:'var(--text2)'}}>
        <span>Question {qi+1} / {questions.length}</span>
        <span>Score: {score}</span>
      </div>
      <div className="rounded-2xl p-4 border" style={{background:'var(--bg3)', borderColor:'var(--border)'}}>
        <p className="text-sm font-medium leading-relaxed" style={{color:'var(--text)'}}>{q.q}</p>
      </div>
      <div className="space-y-2">
        {(q.options || []).map((opt, i) => {
          const letter = opt.charAt(0)
          const isCorrect = letter === q.answer
          const isSelected = selected === letter
          let bg = 'var(--bg3)', bc = 'var(--border)', clr = 'var(--text)'
          if (answered) {
            if (isCorrect) { bg='rgba(34,197,94,0.12)'; bc='#22c55e'; clr='#22c55e' }
            else if (isSelected && !isCorrect) { bg='rgba(239,68,68,0.12)'; bc='#ef4444'; clr='#ef4444' }
          } else if (isSelected) { bg='rgba(124,92,252,0.12)'; bc='var(--accent)'; clr='var(--accent2)' }
          return (
            <button key={i} onClick={() => !answered && setSel(letter)}
              disabled={answered}
              className="w-full text-left px-4 py-3 rounded-xl text-sm border transition-all"
              style={{background:bg, borderColor:bc, color:clr}}>
              {opt}
            </button>
          )
        })}
      </div>
      {answered && (
        <div className="space-y-2">
          <p className="text-xs p-3 rounded-xl" style={{background:'rgba(124,92,252,0.1)', color:'var(--text2)'}}>
            💡 {q.explanation}
          </p>
          <button
            onClick={() => {
              if (selected === q.answer) setScore(s=>s+1)
              if (qi < questions.length-1) { setQi(q=>q+1); setSel(null) }
              else setDone(true)
            }}
            className="w-full py-2.5 rounded-xl text-sm font-semibold text-white"
            style={{background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)'}}>
            {qi < questions.length-1 ? 'Next Question →' : 'See Results'}
          </button>
        </div>
      )}
    </div>
  )
}

const mdComp = {
  p:      ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed text-sm" style={{color:'var(--text)'}}>{children}</p>,
  h1:     ({ children }) => <h1 className="text-base font-bold mb-2 mt-3" style={{background:'linear-gradient(90deg,#7c5cfc,#38bdf8)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent'}}>{children}</h1>,
  h2:     ({ children }) => <h2 className="text-sm font-bold mb-1 mt-3" style={{color:'var(--text)'}}>{children}</h2>,
  h3:     ({ children }) => <h3 className="text-sm font-semibold mb-1 mt-2" style={{color:'var(--text)'}}>{children}</h3>,
  ul:     ({ children }) => <ul className="list-disc list-inside mb-2 space-y-0.5">{children}</ul>,
  ol:     ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-0.5">{children}</ol>,
  li:     ({ children }) => <li className="text-sm" style={{color:'var(--text)'}}>{children}</li>,
  strong: ({ children }) => <strong className="font-semibold" style={{color:'var(--text)'}}>{children}</strong>,
  code:   ({ children }) => <code className="text-xs px-1.5 py-0.5 rounded" style={{background:'rgba(124,92,252,0.1)',color:'#a78bfa'}}>{children}</code>,
  blockquote: ({ children }) => <blockquote className="border-l-2 pl-3 my-2 text-xs italic" style={{borderColor:'var(--accent)',color:'var(--text2)'}}>{children}</blockquote>,
}

export default function JarvisPage() {
  const location  = useLocation()
  const navigate  = useNavigate()
  const state     = location.state || {}

  const [docs, setDocs]         = useState([])
  const [learning, setLearning] = useState([])
  const [selDoc, setSelDoc]     = useState(state.document_id ? { document_id: state.document_id, filename: state.filename, subject: state.subject } : null)
  const [activeTool, setTool]   = useState(state.tool || null)
  const [topic, setTopic]       = useState('')
  const [concept, setConcept]   = useState('')
  const [explainStyle, setStyle]= useState('normal')
  const [result, setResult]     = useState(null)
  const [loading, setLoading]   = useState(false)
  const [count, setCount]       = useState(6)

  useEffect(() => {
    const load = async () => {
      try {
        const [dRes, lRes] = await Promise.all([listDocuments(), jarvisLearning()])
        const ready = (dRes.documents || []).filter(d => d.status === 'ready')
        setDocs(ready)
        const lDocs = lRes.documents || []
        setLearning(lDocs)
        // merge subject info
        if (!selDoc && lDocs.length > 0) {
          setSelDoc({ document_id: lDocs[0].document_id, filename: lDocs[0].filename, subject: lDocs[0].subject })
        } else if (!selDoc && ready.length > 0) {
          setSelDoc({ document_id: ready[0].document_id, filename: ready[0].filename })
        }
      } catch { /* silent */ }
    }
    load()
  }, [])

  // Merge learning data into docs
  const enrichedDocs = docs.map(d => {
    const l = learning.find(x => x.document_id === d.document_id)
    return { ...d, subject: l?.subject || d.filename, color: l?.color || '#6366f1', progress_pct: l?.progress_pct || 0 }
  })

  const run = useCallback(async () => {
    if (!activeTool) { toast.error('Select a tool'); return }
    if (activeTool !== 'explain' && !selDoc) { toast.error('Select a document'); return }
    if (activeTool === 'explain' && !concept.trim()) { toast.error('Enter a concept'); return }

    soundClick()
    setLoading(true)
    setResult(null)
    try {
      let data
      switch (activeTool) {
        case 'summarize':   data = await jarvisSummarize(selDoc.document_id, topic || null); break
        case 'flashcards':  data = await jarvisFlashcards(selDoc.document_id, topic || null, count); break
        case 'quiz':        data = await jarvisQuiz(selDoc.document_id, topic || null, count); break
        case 'notes':       data = await jarvisNotes(selDoc.document_id, topic || null); break
        case 'roadmap':     data = await jarvisRoadmap(selDoc.document_id, topic || null); break
        case 'explain':     data = await jarvisExplain(concept, selDoc?.document_id, explainStyle); break
      }
      soundSuccess()
      setResult(data)
    } catch (err) {
      soundError()
      toast.error(extractErrorMessage(err))
    } finally { setLoading(false) }
  }, [activeTool, selDoc, topic, concept, explainStyle, count])

  return (
    <div className="flex h-full overflow-hidden">

      {/* ── Left: doc + tool selector ─────────────────────── */}
      <div className="w-64 flex flex-col shrink-0 overflow-y-auto border-r border-[var(--border)] ss"
           style={{background:'var(--sidebar-bg)'}}>

        {/* Header */}
        <div className="p-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-6 h-6 rounded-lg flex items-center justify-center text-sm"
                 style={{background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)'}}>
              <Zap size={12} color="white"/>
            </div>
            <h2 className="text-sm font-bold" style={{color:'var(--text)'}}>JARVIS</h2>
          </div>
          <p className="text-xs" style={{color:'var(--text2)'}}>AI Study Assistant</p>
        </div>

        {/* Documents */}
        <div className="p-3 border-b border-[var(--border)]">
          <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{color:'var(--text3)'}}>Your Documents</p>
          {enrichedDocs.length === 0 ? (
            <div className="text-xs text-center py-3" style={{color:'var(--text3)'}}>
              <p>No documents yet.</p>
              <button onClick={() => navigate('/upload')} className="underline mt-1" style={{color:'var(--accent2)'}}>Upload one</button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {enrichedDocs.map(d => (
                <DocCard key={d.document_id} doc={d}
                  selected={selDoc?.document_id === d.document_id}
                  onClick={() => { soundClick(); setSelDoc(d); setResult(null) }} />
              ))}
            </div>
          )}
        </div>

        {/* Tools */}
        <div className="p-3 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider mb-2" style={{color:'var(--text3)'}}>Study Tools</p>
          <div className="space-y-1">
            {TOOLS.map(t => (
              <button key={t.id}
                onClick={() => { soundClick(); setTool(t.id); setResult(null) }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs border transition-all"
                style={{
                  background: activeTool===t.id ? `${t.color}18` : 'transparent',
                  borderColor: activeTool===t.id ? t.color : 'transparent',
                  color: activeTool===t.id ? t.color : 'var(--text2)',
                }}>
                <span className="text-base">{t.icon}</span>
                <div>
                  <p className="font-semibold">{t.label}</p>
                  <p className="text-xs opacity-70">{t.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right: content area ─────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Config bar */}
        <div className="p-4 border-b border-[var(--border)] space-y-3" style={{background:'var(--bg2)'}}>
          <div className="flex items-center gap-3 flex-wrap">
            {selDoc && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs"
                   style={{background:'rgba(124,92,252,0.1)', border:'1px solid var(--accent)', color:'var(--accent2)'}}>
                <span>📄</span>
                <span className="font-medium truncate max-w-[160px]">{selDoc.filename}</span>
              </div>
            )}
            {activeTool && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs"
                   style={{background:'rgba(20,184,166,0.1)', border:'1px solid rgba(20,184,166,0.3)', color:'#2dd4bf'}}>
                {TOOLS.find(t=>t.id===activeTool)?.icon} {TOOLS.find(t=>t.id===activeTool)?.label}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {activeTool === 'explain' ? (
              <>
                <input value={concept} onChange={e=>setConcept(e.target.value)}
                  placeholder="Concept to explain (e.g. Binary Trees, Recursion…)"
                  className="inp flex-1 rounded-xl px-3 py-2 text-sm min-w-[200px]" />
                <select value={explainStyle} onChange={e=>setStyle(e.target.value)}
                  className="inp rounded-xl px-3 py-2 text-xs"
                  style={{background:'var(--bg3)'}}>
                  {['normal','simple','eli5','detailed'].map(s => (
                    <option key={s} value={s}>{s.charAt(0).toUpperCase()+s.slice(1)}</option>
                  ))}
                </select>
              </>
            ) : (
              <input value={topic} onChange={e=>setTopic(e.target.value)}
                placeholder="Optional: focus on specific topic or chapter (e.g. 'Binary Trees')"
                className="inp flex-1 rounded-xl px-3 py-2 text-sm" />
            )}

            {(activeTool==='flashcards' || activeTool==='quiz') && (
              <select value={count} onChange={e=>setCount(Number(e.target.value))}
                className="inp rounded-xl px-3 py-2 text-xs"
                style={{background:'var(--bg3)'}}>
                {[3,5,8,10,15].map(n => <option key={n} value={n}>{n} items</option>)}
              </select>
            )}

            <button onClick={run} disabled={loading || (!selDoc && activeTool!=='explain') || (activeTool==='explain'&&!concept.trim())}
              className="px-5 py-2 rounded-xl text-sm font-semibold text-white flex items-center gap-2 disabled:opacity-40"
              style={{background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)'}}>
              {loading ? <Loader2 size={14} className="animate-spin"/> : <Zap size={14}/>}
              {loading ? 'Generating…' : 'Generate'}
            </button>

            {result && (
              <button onClick={() => setResult(null)}
                className="p-2 rounded-xl hover:bg-white/5 transition-all" style={{color:'var(--text3)'}}>
                <RotateCcw size={14}/>
              </button>
            )}
          </div>
        </div>

        {/* Result area */}
        <div className="flex-1 overflow-y-auto p-5 ss">
          {!activeTool && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-4">
              <div className="text-6xl fl">🤖</div>
              <h2 className="text-lg font-bold" style={{color:'var(--text)'}}>Select a Study Tool</h2>
              <p className="text-sm max-w-xs" style={{color:'var(--text2)'}}>
                Choose a tool from the left sidebar. JARVIS will generate study materials from your uploaded documents.
              </p>
              <div className="grid grid-cols-3 gap-2 mt-4">
                {TOOLS.map(t => (
                  <button key={t.id} onClick={() => { soundClick(); setTool(t.id) }}
                    className="p-3 rounded-xl border text-center transition-all hover:scale-105"
                    style={{background:t.color+'15', borderColor:t.color+'40'}}>
                    <span className="text-2xl">{t.icon}</span>
                    <p className="text-xs font-semibold mt-1" style={{color:t.color}}>{t.label}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTool && !result && !loading && (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-3">
              <span className="text-4xl">{TOOLS.find(t=>t.id===activeTool)?.icon}</span>
              <h3 className="text-base font-semibold" style={{color:'var(--text)'}}>
                {TOOLS.find(t=>t.id===activeTool)?.label}
              </h3>
              <p className="text-sm" style={{color:'var(--text2)'}}>
                {selDoc ? `Ready to generate from "${selDoc.filename}"` : 'Select a document first'}
              </p>
              {selDoc && (
                <button onClick={run}
                  className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white mt-2"
                  style={{background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)'}}>
                  Generate Now ⚡
                </button>
              )}
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center justify-center h-full space-y-4">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl"
                   style={{background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', animation:'float 2s ease-in-out infinite'}}>
                🤖
              </div>
              <p className="text-sm font-semibold" style={{color:'var(--text)'}}>JARVIS is thinking…</p>
              <p className="text-xs" style={{color:'var(--text2)'}}>Generating {TOOLS.find(t=>t.id===activeTool)?.label} from your document</p>
              <div className="w-48 h-1 rounded-full overflow-hidden" style={{background:'var(--border)'}}>
                <div className="h-full rounded-full pbar" />
              </div>
            </div>
          )}

          {result && !loading && (
            <div className="space-y-4 fu">
              {/* Result header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{TOOLS.find(t=>t.id===activeTool)?.icon}</span>
                  <h3 className="text-sm font-bold" style={{color:'var(--text)'}}>
                    {TOOLS.find(t=>t.id===activeTool)?.label}
                    {result.filename && <span className="text-xs font-normal ml-2" style={{color:'var(--text2)'}}>— {result.filename}</span>}
                  </h3>
                </div>
                <button onClick={() => { navigator.clipboard.writeText(result.content || JSON.stringify(result)); toast.success('Copied!') }}
                  className="text-xs px-2 py-1 rounded-lg hover:bg-white/5" style={{color:'var(--text3)'}}>
                  Copy
                </button>
              </div>

              {/* Flashcards */}
              {result.type === 'flashcards' && <FlashcardDeck cards={result.cards} />}

              {/* Quiz */}
              {result.type === 'quiz' && <QuizGame questions={result.questions} />}

              {/* Markdown content (summary, notes, roadmap, explanation) */}
              {result.content && result.type !== 'flashcards' && result.type !== 'quiz' && (
                <div className="rounded-2xl p-5 border" style={{background:'var(--bg2)', borderColor:'var(--border)'}}>
                  <div className="prose-ai max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComp}>
                      {result.content}
                    </ReactMarkdown>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
