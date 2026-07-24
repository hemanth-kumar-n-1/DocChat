import { useState } from 'react'
import { ChevronDown, ChevronUp, BookOpen, FileText } from 'lucide-react'

function SourceCard({ source, index }) {
  const score   = typeof source.score === 'number' ? source.score.toFixed(3) : '—'
  const snippet = source.text?.length > 200 ? source.text.slice(0, 200) + '…' : source.text
  const colors  = ['indigo','purple','sky','teal','amber']
  const c       = colors[index % colors.length]
  const colorMap = {
    indigo: 'border-indigo-500/20 bg-indigo-500/5 text-indigo-300',
    purple: 'border-purple-500/20 bg-purple-500/5 text-purple-300',
    sky:    'border-sky-500/20 bg-sky-500/5 text-sky-300',
    teal:   'border-teal-500/20 bg-teal-500/5 text-teal-300',
    amber:  'border-amber-500/20 bg-amber-500/5 text-amber-300',
  }

  return (
    <div className={`rounded-xl border p-3 text-xs space-y-1.5 ${colorMap[c]}`}>
      <div className="flex items-center justify-between">
        <span className="font-semibold flex items-center gap-1.5 truncate max-w-[65%]">
          <FileText size={10} />
          [{index + 1}] {source.filename}
        </span>
        <div className="flex gap-2 text-slate-500 shrink-0">
          <span>p.{source.page_number}</span>
          <span className="opacity-60">·</span>
          <span>{score}</span>
        </div>
      </div>
      <p className="text-slate-400 leading-relaxed">{snippet}</p>
    </div>
  )
}

export default function SourcesPanel({ sources }) {
  const [open, setOpen] = useState(false)
  if (!sources || sources.length === 0) return null

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-400 transition-colors select-none px-2 py-1 rounded-lg hover:bg-white/5"
      >
        <BookOpen size={11} />
        {sources.length} source{sources.length !== 1 ? 's' : ''}
        {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {sources.map((src, i) => (
            <SourceCard key={src.chunk_id || i} source={src} index={i} />
          ))}
        </div>
      )}
    </div>
  )
}
