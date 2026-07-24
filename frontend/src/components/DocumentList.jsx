import { Trash2, FileText, FileType, File, CheckCircle, XCircle, Loader2, Clock } from 'lucide-react'

function FileIcon({ filename }) {
  const ext = filename?.split('.').pop()?.toLowerCase()
  if (ext === 'pdf')  return <div className="w-8 h-8 rounded-lg bg-red-500/15 border border-red-500/20 flex items-center justify-center"><FileType size={14} className="text-red-400" /></div>
  if (ext === 'docx') return <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center"><FileText size={14} className="text-blue-400" /></div>
  return <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/20 flex items-center justify-center"><File size={14} className="text-teal-400" /></div>
}

function StatusBadge({ status }) {
  if (status === 'ready')
    return <span className="flex items-center gap-1 text-emerald-400 text-xs font-medium bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-400/20"><CheckCircle size={10} />Ready</span>
  if (status === 'error')
    return <span className="flex items-center gap-1 text-red-400 text-xs font-medium bg-red-400/10 px-2 py-0.5 rounded-full border border-red-400/20"><XCircle size={10} />Error</span>
  return <span className="flex items-center gap-1 text-amber-400 text-xs font-medium bg-amber-400/10 px-2 py-0.5 rounded-full border border-amber-400/20"><Loader2 size={10} className="animate-spin" />Processing</span>
}

export default function DocumentList({ documents, onDelete, deletingIds }) {
  if (documents.length === 0) {
    return (
      <div className="text-center py-14 space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto">
          <File size={22} className="text-slate-500" />
        </div>
        <p className="text-slate-500 text-sm">No documents yet — drop a file above to get started</p>
      </div>
    )
  }

  return (
    <ul className="space-y-2">
      {documents.map(doc => (
        <li key={doc.document_id}
          className="card-hover flex items-center gap-3 glass rounded-xl px-4 py-3 border border-white/5 hover:border-indigo-500/30"
        >
          <FileIcon filename={doc.filename} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-200 truncate">{doc.filename}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {doc.chunk_count > 0 && <span className="text-indigo-400/70">{doc.chunk_count} chunks</span>}
              {doc.chunk_count > 0 && doc.uploaded_at && <span className="mx-1">·</span>}
              {doc.uploaded_at && new Date(doc.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </p>
          </div>
          <StatusBadge status={doc.status} />
          <button
            onClick={() => onDelete(doc.document_id)}
            disabled={deletingIds.has(doc.document_id)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 transition-all"
          >
            {deletingIds.has(doc.document_id) ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          </button>
        </li>
      ))}
    </ul>
  )
}
