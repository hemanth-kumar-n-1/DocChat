import { useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { UploadCloud, FileText } from 'lucide-react'

const ACCEPTED = {
  'application/pdf': ['.pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt'],
}

export default function DropZone({ onFiles, disabled }) {
  const onDrop = useCallback((accepted) => {
    if (accepted.length > 0) onFiles(accepted)
  }, [onFiles])

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop, accept: ACCEPTED, disabled, maxSize: 50 * 1024 * 1024,
  })

  return (
    <div
      {...getRootProps()}
      className={`
        relative flex flex-col items-center justify-center gap-4
        border-2 border-dashed rounded-2xl p-12 cursor-pointer
        transition-all duration-300 select-none overflow-hidden
        ${isDragReject  ? 'border-red-500/60 bg-red-950/20'
        : isDragActive  ? 'border-indigo-400/80 bg-indigo-950/20 glow-indigo scale-[1.01]'
        : disabled      ? 'border-white/10 opacity-50 cursor-not-allowed'
        : 'border-white/10 hover:border-indigo-500/50 hover:bg-white/[0.02] glass'
        }
      `}
    >
      <input {...getInputProps()} />

      {/* Background pattern */}
      <div className="absolute inset-0 opacity-5"
        style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '24px 24px' }}
      />

      <div className={`relative w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300
        ${isDragActive ? 'btn-gradient glow-indigo' : 'bg-white/5 border border-white/10'}`}>
        <UploadCloud size={26} className={isDragActive ? 'text-white' : 'text-indigo-400'} />
      </div>

      {isDragReject ? (
        <p className="relative text-red-400 font-medium text-sm">Only PDF, DOCX, and TXT files supported</p>
      ) : isDragActive ? (
        <p className="relative text-indigo-300 font-semibold text-base">Drop to upload!</p>
      ) : (
        <div className="relative text-center space-y-1">
          <p className="text-slate-200 font-medium">
            Drag & drop files here, or <span className="text-indigo-400 hover:text-indigo-300 transition-colors">click to browse</span>
          </p>
          <p className="text-slate-500 text-xs flex items-center justify-center gap-1">
            <FileText size={11} /> PDF · DOCX · TXT &nbsp;·&nbsp; max 50 MB
          </p>
        </div>
      )}
    </div>
  )
}
