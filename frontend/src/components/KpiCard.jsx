export default function KpiCard({ label, value, unit, description, color = 'teal' }) {
  const styles = {
    teal:   { border: 'border-teal-500/30',   bg: 'from-teal-600/10 to-teal-900/5',   text: 'text-teal-300'   },
    emerald:{ border: 'border-emerald-500/30', bg: 'from-emerald-600/10 to-emerald-900/5', text: 'text-emerald-300' },
    coral:  { border: 'border-orange-500/30',  bg: 'from-orange-600/10 to-orange-900/5',   text: 'text-orange-300'  },
    amber:  { border: 'border-amber-500/30',   bg: 'from-amber-600/10 to-amber-900/5',   text: 'text-amber-300'   },
    indigo: { border: 'border-indigo-500/30',  bg: 'from-indigo-600/10 to-indigo-900/5',  text: 'text-indigo-300'  },
  }
  const s = styles[color] || styles.teal

  return (
    <div className={`card-hover rounded-2xl border ${s.border} bg-gradient-to-br ${s.bg} p-5 flex flex-col gap-1 shadow-md backdrop-blur-sm`}>
      <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">{label}</span>
      <div className="flex items-baseline gap-1 mt-1">
        <span className={`text-3xl font-bold ${s.text}`}>{value}</span>
        {unit && <span className="text-sm text-slate-500">{unit}</span>}
      </div>
      {description && <p className="text-xs text-slate-500 mt-1 leading-relaxed">{description}</p>}
    </div>
  )
}
