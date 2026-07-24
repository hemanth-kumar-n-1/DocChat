import { useState, Fragment } from 'react'
import { CheckCircle, XCircle, ChevronDown, ChevronUp } from 'lucide-react'

function ScoreBadge({ score }) {
  const cfg =
    score >= 5 ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' :
    score >= 4 ? 'bg-green-500/15 text-green-400 border-green-500/30' :
    score >= 3 ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
    score >= 2 ? 'bg-orange-500/15 text-orange-400 border-orange-500/30' :
                 'bg-red-500/15 text-red-400 border-red-500/30'
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${cfg}`}>
      {score}/5
    </span>
  )
}

function ExpandedRow({ result }) {
  return (
    <tr>
      <td colSpan={6} className="px-4 pb-4">
        <div className="glass rounded-xl p-4 border border-white/5 grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-2">Generated Answer</p>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{result.generated_answer}</p>
          </div>
          <div className="space-y-3">
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-1">Faithfulness Reasoning</p>
              <p className="text-sm text-slate-300">{result.faithfulness_reasoning}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-1">Relevancy Reasoning</p>
              <p className="text-sm text-slate-300">{result.relevancy_reasoning}</p>
            </div>
          </div>
          {result.retrieved_sources?.length > 0 && (
            <div className="md:col-span-2">
              <p className="text-xs text-slate-500 uppercase tracking-wider font-medium mb-2">Retrieved Sources</p>
              <div className="flex flex-wrap gap-2">
                {result.retrieved_sources.map((src, i) => (
                  <span key={i} className="text-xs glass border border-white/10 rounded-lg px-2 py-1 text-slate-300">
                    {src.filename} <span className="text-indigo-400">p.{src.page_number}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </td>
    </tr>
  )
}

export default function EvalTable({ results }) {
  const [expanded, setExpanded] = useState(new Set())
  const toggle = (i) => setExpanded(prev => {
    const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n
  })

  return (
    <div className="overflow-x-auto rounded-2xl border border-white/8 glass">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/8 text-slate-500 text-xs uppercase tracking-wider">
            <th className="px-4 py-3 text-left font-medium">#</th>
            <th className="px-4 py-3 text-left font-medium">Question</th>
            <th className="px-4 py-3 text-center font-medium">Hit</th>
            <th className="px-4 py-3 text-center font-medium">Faithfulness</th>
            <th className="px-4 py-3 text-center font-medium">Relevancy</th>
            <th className="px-4 py-3 w-8" />
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {results.map((result, i) => (
            <Fragment key={i}>
              <tr className="hover:bg-white/3 cursor-pointer transition-colors" onClick={() => toggle(i)}>
                <td className="px-4 py-3 text-slate-600 text-xs">{i + 1}</td>
                <td className="px-4 py-3 text-slate-300 max-w-xs">
                  <span className="line-clamp-2 text-xs">{result.question}</span>
                </td>
                <td className="px-4 py-3 text-center">
                  {result.hit
                    ? <CheckCircle size={15} className="text-emerald-400 inline drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]" />
                    : <XCircle    size={15} className="text-red-400 inline" />
                  }
                </td>
                <td className="px-4 py-3 text-center"><ScoreBadge score={result.faithfulness_score} /></td>
                <td className="px-4 py-3 text-center"><ScoreBadge score={result.relevancy_score} /></td>
                <td className="px-4 py-3 text-center text-slate-600">
                  {expanded.has(i) ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </td>
              </tr>
              {expanded.has(i) && <ExpandedRow result={result} />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
