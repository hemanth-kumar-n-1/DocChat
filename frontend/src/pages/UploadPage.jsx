import { useState, useEffect, useCallback, useRef } from 'react'
import toast from 'react-hot-toast'
import { useDropzone } from 'react-dropzone'
import { uploadDocument, listDocuments, deleteDocument, pollDocumentStatus, extractErrorMessage } from '../api/client'
import { soundSuccess, soundError, soundClick } from '../hooks/useSounds'
import { Trash2, RefreshCw, Upload, FileText, FileType, File, CheckCircle,
         XCircle, Loader2, Sparkles, FolderOpen, Cloud } from 'lucide-react'

const POLL_MS = 1200

function FileCard({ doc, onDelete, deleting }) {
  const ext = doc.filename?.split('.').pop()?.toLowerCase()
  const icons = { pdf: { i:'📕', c:'#ef4444' }, docx:{ i:'📘', c:'#3b82f6' }, txt:{ i:'📄', c:'#14b8a6' }, pptx:{ i:'📙', c:'#f97316' }, xlsx:{ i:'📗', c:'#22c55e' } }
  const fi = icons[ext] || { i:'📄', c:'#6366f1' }
  const [hov, setHov] = useState(false)

  return (
    <div onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{
        display:'flex', alignItems:'center', gap:12, padding:'12px 14px',
        borderRadius:14, transition:'all 0.18s',
        background: hov ? `${fi.c}10` : 'rgba(255,255,255,0.03)',
        border:`1px solid ${hov ? fi.c+'35' : 'rgba(255,255,255,0.07)'}`,
        transform: hov ? 'translateY(-1px)' : 'none',
      }}>
      <div style={{
        width:36, height:36, borderRadius:10, flexShrink:0, fontSize:20,
        display:'flex', alignItems:'center', justifyContent:'center',
        background:`${fi.c}18`, border:`1px solid ${fi.c}30`,
      }}>{fi.i}</div>
      <div style={{ flex:1, minWidth:0 }}>
        <p style={{ fontSize:12, fontWeight:600, color:'rgba(255,255,255,0.9)', margin:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
          {doc.filename}
        </p>
        <p style={{ fontSize:10, color:'rgba(255,255,255,0.35)', margin:'3px 0 0' }}>
          {doc.chunk_count > 0 && <span style={{ color:fi.c+'cc' }}>{doc.chunk_count} chunks</span>}
          {doc.chunk_count > 0 && ' · '}
          {doc.uploaded_at && new Date(doc.uploaded_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}
        </p>
      </div>
      {/* Status */}
      {doc.status === 'ready' && <span style={{ fontSize:10, padding:'3px 8px', borderRadius:20, background:'rgba(34,197,94,0.12)', color:'#4ade80', border:'1px solid rgba(34,197,94,0.25)', whiteSpace:'nowrap' }}>✓ Ready</span>}
      {doc.status === 'error' && <span style={{ fontSize:10, padding:'3px 8px', borderRadius:20, background:'rgba(239,68,68,0.12)', color:'#f87171', border:'1px solid rgba(239,68,68,0.25)', whiteSpace:'nowrap' }}>✗ Error</span>}
      {doc.status === 'processing' && <span style={{ fontSize:10, padding:'3px 8px', borderRadius:20, background:'rgba(251,191,36,0.12)', color:'#fbbf24', border:'1px solid rgba(251,191,36,0.25)', whiteSpace:'nowrap', display:'flex', alignItems:'center', gap:4 }}><Loader2 size={9} className="animate-spin"/> Processing</span>}
      {/* Delete */}
      <button onClick={()=>onDelete(doc.document_id)} disabled={deleting}
        style={{ padding:6, borderRadius:8, border:'none', cursor:'pointer', background:'transparent', color: hov ? '#f87171' : 'rgba(255,255,255,0.2)', transition:'all 0.15s', flexShrink:0 }}>
        {deleting ? <Loader2 size={14} className="animate-spin"/> : <Trash2 size={14}/>}
      </button>
    </div>
  )
}

export default function UploadPage() {
  const [docs, setDocs]           = useState([])
  const [uploading, setUploading] = useState(false)
  const [uploadPct, setUploadPct] = useState(null)
  const [processing, setProcessing] = useState({})
  const [deletingIds, setDeleting]  = useState(new Set())
  const [loading, setLoading]       = useState(true)
  const pollTimers = useRef({})

  const fetchDocs = useCallback(async () => {
    try { const d = await listDocuments(); setDocs(d.documents || []) }
    catch (e) { toast.error('Could not load documents: ' + extractErrorMessage(e)) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchDocs() }, [fetchDocs])
  useEffect(() => () => Object.values(pollTimers.current).forEach(clearInterval), [])

  const startPolling = useCallback((id, name, toastId) => {
    if (pollTimers.current[id]) return
    const STAGES = { queued:'Queued',parsing:'Parsing',chunking:'Chunking',embedding:'Embedding',storing:'Storing',done:'Done' }
    pollTimers.current[id] = setInterval(async () => {
      try {
        const s = await pollDocumentStatus(id)
        setProcessing(p => ({ ...p, [id]: { stage: STAGES[s.stage]||s.stage, pct: s.progress, name } }))
        if (s.status === 'ready') {
          clearInterval(pollTimers.current[id]); delete pollTimers.current[id]
          setProcessing(p => { const n={...p}; delete n[id]; return n })
          soundSuccess(); toast.success(`"${name}" ready — ${s.chunk_count} chunks`, { id: toastId })
          fetchDocs()
        } else if (s.status === 'error') {
          clearInterval(pollTimers.current[id]); delete pollTimers.current[id]
          setProcessing(p => { const n={...p}; delete n[id]; return n })
          soundError(); toast.error(`Failed: ${s.error_message}`, { id: toastId })
          fetchDocs()
        }
      } catch { /* ignore transient */ }
    }, POLL_MS)
  }, [fetchDocs])

  const onDrop = useCallback(async (accepted) => {
    for (const file of accepted) {
      setUploading(true); setUploadPct(0)
      const tid = toast.loading(`Uploading ${file.name}…`)
      try {
        const r = await uploadDocument(file, p => setUploadPct(p))
        if (r.status === 'ready') {
          soundSuccess(); toast.success(r.message, { id: tid }); fetchDocs()
        } else {
          toast.loading(`Processing "${file.name}"…`, { id: tid })
          setProcessing(p => ({ ...p, [r.document_id]: { stage:'Queued', pct:0, name:file.name } }))
          startPolling(r.document_id, file.name, tid)
          fetchDocs()
        }
      } catch (e) { soundError(); toast.error(extractErrorMessage(e), { id: tid }) }
      finally { setUploading(false); setUploadPct(null) }
    }
  }, [fetchDocs, startPolling])

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: { 'application/pdf':['.pdf'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':['.docx'], 'text/plain':['.txt'] },
    disabled: uploading,
    maxSize: 50*1024*1024,
  })

  const handleDelete = async (id) => {
    const doc = docs.find(d=>d.document_id===id)
    if (!window.confirm(`Delete "${doc?.filename}"?`)) return
    soundClick()
    setDeleting(p => new Set(p).add(id))
    try { await deleteDocument(id); toast.success('Deleted.'); setDocs(p=>p.filter(d=>d.document_id!==id)) }
    catch (e) { soundError(); toast.error(extractErrorMessage(e)) }
    finally { setDeleting(p => { const n=new Set(p); n.delete(id); return n }) }
  }

  const ready = docs.filter(d=>d.status==='ready')
  const totalChunks = docs.reduce((a,d)=>a+(d.chunk_count||0),0)

  return (
    <div style={{ height:'100%', overflowY:'auto', padding:'28px 28px' }} className="ss">
      <div style={{ maxWidth:780, margin:'0 auto', display:'flex', flexDirection:'column', gap:24 }}>

        {/* Header */}
        <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between' }}>
          <div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:4 }}>
              <div style={{ width:34, height:34, borderRadius:10, background:'linear-gradient(135deg,#5b3fd4,#7c5cfc)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                <Upload size={16} color="white"/>
              </div>
              <h1 style={{ fontSize:22, fontWeight:800, color:'white', margin:0, background:'linear-gradient(90deg,#a78bfa,#67e8f9)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
                Documents
              </h1>
            </div>
            <p style={{ fontSize:12, color:'rgba(255,255,255,0.4)', margin:0, paddingLeft:44 }}>
              Upload PDFs, DOCX, or TXT files — automatically chunked, embedded, and indexed
            </p>
          </div>
          <button onClick={fetchDocs} style={{ padding:8, borderRadius:10, border:'1px solid rgba(255,255,255,0.1)', background:'transparent', cursor:'pointer', color:'rgba(255,255,255,0.4)' }}>
            <RefreshCw size={14} className={loading?'animate-spin':''}/>
          </button>
        </div>

        {/* Stats bar */}
        {docs.length > 0 && (
          <div style={{ display:'flex', gap:12 }}>
            {[
              { label:'Total Files',  value: docs.length,      color:'#7c5cfc' },
              { label:'Ready',        value: ready.length,     color:'#22c55e' },
              { label:'Total Chunks', value: totalChunks,      color:'#38bdf8' },
            ].map((s,i) => (
              <div key={i} style={{
                flex:1, padding:'12px 16px', borderRadius:14,
                background:`${s.color}10`, border:`1px solid ${s.color}25`,
              }}>
                <p style={{ fontSize:20, fontWeight:800, color:s.color, margin:0 }}>{s.value}</p>
                <p style={{ fontSize:10, color:'rgba(255,255,255,0.4)', margin:0 }}>{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Drop zone */}
        <div {...getRootProps()} style={{
          borderRadius:20, padding:'36px 24px', cursor:'pointer', textAlign:'center',
          border:`2px dashed ${isDragReject ? '#ef4444' : isDragActive ? '#7c5cfc' : 'rgba(124,92,252,0.35)'}`,
          background: isDragActive ? 'rgba(124,92,252,0.08)' : 'rgba(255,255,255,0.02)',
          transform: isDragActive ? 'scale(1.01)' : 'none',
          boxShadow: isDragActive ? '0 0 30px rgba(124,92,252,0.2)' : 'none',
          transition:'all 0.2s', opacity: uploading ? 0.6 : 1,
          position:'relative', overflow:'hidden',
        }}>
          <input {...getInputProps()}/>
          <div style={{
            position:'absolute', inset:0, opacity:0.03,
            backgroundImage:'radial-gradient(circle at 1px 1px,white 1px,transparent 0)',
            backgroundSize:'24px 24px', pointerEvents:'none',
          }}/>
          <div style={{
            width:56, height:56, borderRadius:16, margin:'0 auto 16px',
            background: isDragActive ? 'linear-gradient(135deg,#5b3fd4,#7c5cfc)' : 'rgba(124,92,252,0.12)',
            border:`1px solid ${isDragActive ? 'transparent' : 'rgba(124,92,252,0.25)'}`,
            display:'flex', alignItems:'center', justifyContent:'center', fontSize:24,
            boxShadow: isDragActive ? '0 8px 24px rgba(124,92,252,0.4)' : 'none',
          }}>
            <Cloud size={24} color={isDragActive ? 'white' : '#a78bfa'}/>
          </div>
          {isDragReject ? (
            <p style={{ color:'#f87171', fontWeight:600, fontSize:14, margin:0 }}>Only PDF, DOCX, and TXT supported</p>
          ) : isDragActive ? (
            <p style={{ color:'#c4b5fd', fontWeight:600, fontSize:14, margin:0 }}>Drop to upload!</p>
          ) : (
            <>
              <p style={{ color:'rgba(255,255,255,0.8)', fontWeight:600, fontSize:14, margin:'0 0 4px' }}>
                Drag & drop files here, or <span style={{ color:'#a78bfa' }}>click to browse</span>
              </p>
              <p style={{ color:'rgba(255,255,255,0.3)', fontSize:11, margin:0 }}>PDF · DOCX · TXT — max 50 MB each</p>
            </>
          )}
        </div>

        {/* Upload progress */}
        {uploading && uploadPct !== null && (
          <div style={{ borderRadius:14, padding:'14px 16px', background:'rgba(124,92,252,0.08)', border:'1px solid rgba(124,92,252,0.2)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'rgba(255,255,255,0.6)', marginBottom:8 }}>
              <span style={{ display:'flex', alignItems:'center', gap:6 }}>
                <span style={{ width:6, height:6, borderRadius:'50%', background:'#a78bfa', display:'inline-block', animation:'pulse .8s ease-in-out infinite alternate' }}/>
                Uploading file…
              </span>
              <span style={{ color:'#a78bfa', fontWeight:700 }}>{uploadPct}%</span>
            </div>
            <div style={{ height:4, background:'rgba(255,255,255,0.06)', borderRadius:4, overflow:'hidden' }}>
              <div style={{ height:'100%', width:`${uploadPct}%`, borderRadius:4, background:'linear-gradient(90deg,#7c5cfc,#38bdf8)', transition:'width 0.2s' }}/>
            </div>
          </div>
        )}

        {/* Background processing */}
        {Object.entries(processing).map(([id,info]) => (
          <div key={id} style={{ borderRadius:14, padding:'14px 16px', background:'rgba(251,191,36,0.06)', border:'1px solid rgba(251,191,36,0.2)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'rgba(255,255,255,0.6)', marginBottom:8 }}>
              <span style={{ display:'flex', alignItems:'center', gap:6, color:'#fbbf24' }}>
                <Sparkles size={12} className="animate-pulse"/>
                {info.name} — {info.stage}…
              </span>
              <span style={{ color:'rgba(255,255,255,0.4)' }}>{info.pct}%</span>
            </div>
            <div style={{ height:4, background:'rgba(255,255,255,0.06)', borderRadius:4, overflow:'hidden' }}>
              <div style={{ height:'100%', width:`${info.pct}%`, borderRadius:4, background:'linear-gradient(90deg,#f59e0b,#f97316)', transition:'width 0.5s' }}/>
            </div>
          </div>
        ))}

        {/* Document list */}
        <div style={{ borderRadius:20, padding:20, background:'rgba(255,255,255,0.02)', border:'1px solid rgba(255,255,255,0.07)' }}>
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:16 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <FolderOpen size={15} style={{ color:'#a78bfa' }}/>
              <span style={{ fontSize:13, fontWeight:600, color:'rgba(255,255,255,0.8)' }}>Indexed Documents</span>
              {docs.length > 0 && (
                <span style={{ fontSize:10, padding:'2px 8px', borderRadius:20, background:'rgba(124,92,252,0.15)', color:'#a78bfa', border:'1px solid rgba(124,92,252,0.25)' }}>
                  {docs.length}
                </span>
              )}
            </div>
          </div>

          {loading ? (
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              {[1,2,3].map(i => (
                <div key={i} style={{ height:56, borderRadius:12, background:'rgba(255,255,255,0.04)', animation:'shimmer 2s infinite linear', backgroundSize:'1000px 100%' }}/>
              ))}
            </div>
          ) : docs.length === 0 ? (
            <div style={{ textAlign:'center', padding:'32px 0' }}>
              <div style={{ fontSize:40, marginBottom:10 }}>📭</div>
              <p style={{ fontSize:13, color:'rgba(255,255,255,0.5)', margin:'0 0 4px' }}>No documents yet</p>
              <p style={{ fontSize:11, color:'rgba(255,255,255,0.25)', margin:0 }}>Drop a file above to get started</p>
            </div>
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
              {docs.map(doc => (
                <FileCard key={doc.document_id} doc={doc}
                  onDelete={handleDelete} deleting={deletingIds.has(doc.document_id)}/>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
