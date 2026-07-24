import { useState } from 'react'
import toast from 'react-hot-toast'
import { Play, Info, Loader2, Download, BarChart2, Sparkles, CheckCircle2, XCircle } from 'lucide-react'
import { runEvaluation, extractErrorMessage } from '../api/client'
import KpiCard from '../components/KpiCard'
import EvalTable from '../components/EvalTable'
import { soundSuccess, soundError, soundClick } from '../hooks/useSounds'

export default function EvalPage() {
  const [results, setResults] = useState(null)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(null)

  const handleRun = async () => {
    soundClick()
    setRunning(true)
    setResults(null)
    const start   = Date.now()
    const toastId = toast.loading('Running evaluation pipeline…')

    try {
      const data = await runEvaluation()
      const secs = ((Date.now() - start) / 1000).toFixed(1)
      setElapsed(secs)
      setResults(data)
      soundSuccess()
      toast.success(`Done in ${secs}s`, { id: toastId })
    } catch (err) {
      soundError()
      toast.error(extractErrorMessage(err), { id: toastId })
    } finally {
      setRunning(false)
    }
  }

  const handleDownload = () => {
    if (!results) return
    soundClick()
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = `docchat-eval-${new Date().toISOString().slice(0,10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const agg = results?.aggregate

  return (
    <div style={{ height:'100%', overflowY:'auto' }} className="ss">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600/30 to-indigo-600/30 border border-purple-500/20 flex items-center justify-center">
              <BarChart2 size={15} className="text-purple-400" />
            </div>
            <h1 className="text-2xl font-bold gradient-text">Evaluation Dashboard</h1>
          </div>
          <p className="text-slate-400 text-sm max-w-xl pl-11">
            Runs each question through the full pipeline — retrieval, reranking, LLM generation —
            and computes real metrics. No hardcoded numbers, ever.
          </p>
        </div>

        <div className="flex gap-2 items-center">
          {results && (
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl glass border border-white/10
                         hover:border-white/20 text-sm font-medium text-slate-300 transition-all hover:scale-105 active:scale-95"
            >
              <Download size={14} /> Export JSON
            </button>
          )}
          <button
            onClick={handleRun}
            disabled={running}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl btn-gradient
                       disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold text-white"
          >
            {running
              ? <><Loader2 size={15} className="animate-spin" /> Running…</>
              : <><Play size={15} /> Run Evaluation</>
            }
          </button>
        </div>
      </div>

      {/* ── Metric legend ── */}
      <div className="glass rounded-2xl p-5 border border-white/8">
        <div className="flex items-center gap-2 text-slate-200 font-semibold mb-4 text-sm">
          <Info size={14} className="text-indigo-400" />
          How to interpret the metrics
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="glass rounded-xl p-3 border border-indigo-500/20 space-y-1">
            <p className="text-indigo-300 font-semibold">Hit Rate@5</p>
            <p className="text-slate-400 leading-relaxed">Was the correct source in the top 5 retrieved chunks? &lt;70% = retrieval problem · &gt;85% = good.</p>
          </div>
          <div className="glass rounded-xl p-3 border border-emerald-500/20 space-y-1">
            <p className="text-emerald-300 font-semibold">Faithfulness</p>
            <p className="text-slate-400 leading-relaxed">Are all answer claims supported by context? LLM-judged 1–5. 5 = fully grounded, no hallucination.</p>
          </div>
          <div className="glass rounded-xl p-3 border border-amber-500/20 space-y-1">
            <p className="text-amber-300 font-semibold">Relevancy</p>
            <p className="text-slate-400 leading-relaxed">Does the answer address the question? LLM-judged 1–5. A correct "I don't know" scores 4–5.</p>
          </div>
        </div>
      </div>

      {/* ── KPI cards ── */}
      {agg && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard label="Hit Rate @ 5" value={`${(agg.hit_rate_at_5 * 100).toFixed(0)}%`}
              description={`${agg.questions_hit} of ${agg.total_questions} retrieved correctly`} color="teal" />
            <KpiCard label="Avg Faithfulness" value={agg.avg_faithfulness.toFixed(1)} unit="/ 5"
              description="Answer claims supported by context" color="emerald" />
            <KpiCard label="Avg Relevancy" value={agg.avg_relevancy.toFixed(1)} unit="/ 5"
              description="Answer directly addresses the question" color="coral" />
          </div>

          {/* Quick summary bar */}
          <div className="glass rounded-xl px-5 py-3 border border-white/5 flex items-center gap-6 text-xs text-slate-400 flex-wrap">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={12} className="text-emerald-400" />
              {agg.questions_hit} hits
            </span>
            <span className="flex items-center gap-1.5">
              <XCircle size={12} className="text-red-400" />
              {agg.total_questions - agg.questions_hit} misses
            </span>
            <span className="flex items-center gap-1.5">
              <Sparkles size={11} className="text-indigo-400" />
              Completed in {elapsed}s
            </span>
            <span className="ml-auto text-slate-600">
              {agg.total_questions} questions evaluated
            </span>
          </div>
        </>
      )}

      {/* ── Running state ── */}
      {running && (
        <div className="glass rounded-2xl p-8 border border-indigo-500/20 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl btn-gradient mx-auto flex items-center justify-center shadow-lg float">
            <Loader2 size={20} className="animate-spin text-white" />
          </div>
          <div>
            <p className="text-slate-200 font-semibold">Evaluation running…</p>
            <p className="text-slate-500 text-sm mt-1">
              Each question goes through retrieval → reranking → LLM generation → 2× LLM judging.
              With 2 parallel workers this takes ~1–3 min.
            </p>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden bg-white/5 max-w-sm mx-auto">
            <div className="h-full progress-bar rounded-full" />
          </div>
        </div>
      )}

      {/* ── Per-question table ── */}
      {results?.per_question?.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">
              Per-Question Breakdown
            </h2>
            <span className="text-xs text-slate-600 normal-case">· click any row to expand</span>
          </div>
          <EvalTable results={results.per_question} />
        </div>
      )}

      {/* ── Empty state ── */}
      {!results && !running && (
        <div className="text-center py-24 space-y-5">
          <div className="w-20 h-20 rounded-3xl glass border border-white/8 flex items-center justify-center mx-auto float">
            <BarChart2 size={32} className="text-slate-600" />
          </div>
          <div className="space-y-2">
            <p className="text-slate-300 font-semibold text-lg">Ready to evaluate</p>
            <p className="text-slate-500 text-sm">
              Upload{' '}
              <code className="bg-white/5 border border-white/10 px-2 py-0.5 rounded text-slate-300 text-xs">
                ai_overview.txt
              </code>
              {' '}from{' '}
              <code className="bg-white/5 border border-white/10 px-2 py-0.5 rounded text-slate-300 text-xs">
                backend/data/
              </code>
              {' '}then click Run Evaluation
            </p>
          </div>
          <button
            onClick={handleRun}
            className="inline-flex items-center gap-2 btn-gradient text-white text-sm font-semibold px-6 py-3 rounded-xl"
          >
            <Play size={14} /> Run Evaluation
          </button>
        </div>
      )}
    </div>
    </div>
  )
}
