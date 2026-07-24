import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { User, Bot, Copy, Check } from 'lucide-react'
import SourcesPanel from './SourcesPanel'

function TypingDots() {
  return (
    <div className="flex items-center gap-1.5 py-1">
      <span className="w-2 h-2 bg-teal-400 rounded-full dot-1" />
      <span className="w-2 h-2 bg-sky-400 rounded-full dot-2" />
      <span className="w-2 h-2 bg-orange-400 rounded-full dot-3" />
    </div>
  )
}

const mdComponents = {
  p:    ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
  strong:({ children }) => <strong className="font-semibold">{children}</strong>,
  em:   ({ children }) => <em className="italic opacity-80">{children}</em>,
  ul:   ({ children }) => <ul className="list-disc list-inside mb-2 space-y-0.5">{children}</ul>,
  ol:   ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-0.5">{children}</ol>,
  li:   ({ children }) => <li>{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-orange-400/60 pl-3 my-2 opacity-75 italic">{children}</blockquote>
  ),
  h1: ({ children }) => <h1 className="text-base font-bold gradient-text mb-2">{children}</h1>,
  h2: ({ children }) => <h2 className="text-sm font-bold mb-1">{children}</h2>,
  h3: ({ children }) => <h3 className="text-sm font-semibold mb-1">{children}</h3>,
  code: ({ inline, children }) =>
    inline
      ? <code className="bg-teal-500/10 text-teal-300 border border-teal-500/20 px-1.5 py-0.5 rounded text-xs font-mono">{children}</code>
      : <pre className="bg-black/40 border border-white/10 rounded-xl p-3 overflow-x-auto my-2 text-xs font-mono text-slate-200">{String(children)}</pre>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer"
       className="text-teal-400 hover:text-orange-400 underline transition-colors">
      {children}
    </a>
  ),
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-white/10
                 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all"
      title="Copy"
    >
      {copied ? <Check size={11} className="text-teal-400" /> : <Copy size={11} />}
    </button>
  )
}

export default function ChatMessage({ message }) {
  const isUser      = message.role === 'user'
  const isLoading   = message.loading === true
  const isStreaming = message.streaming === true
  const ref         = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.opacity = '0'
    el.style.transform = 'translateY(10px)'
    requestAnimationFrame(() => {
      el.style.transition = 'opacity 0.22s ease, transform 0.22s ease'
      el.style.opacity    = '1'
      el.style.transform  = 'translateY(0)'
    })
  }, [])

  const time = message.ts
    ? new Date(message.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div ref={ref} className={`flex gap-3 group ${isUser ? 'flex-row-reverse' : ''}`}>
      {/* Avatar */}
      <div className={`shrink-0 w-8 h-8 rounded-xl flex items-center justify-center shadow-md
        ${isUser
          ? 'btn-primary'
          : 'glass border border-teal-500/20 bg-teal-500/10'
        }`}>
        {isUser
          ? <User size={14} className="text-white" />
          : <Bot  size={14} className="text-teal-300" />
        }
      </div>

      {/* Bubble */}
      <div className={`max-w-[80%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
        <div className={`px-4 py-3 text-sm shadow-sm ${isUser ? 'msg-user' : 'msg-assistant'}`}>
          {isLoading ? (
            <TypingDots />
          ) : isUser ? (
            <span className="whitespace-pre-wrap text-white">{message.content}</span>
          ) : (
            <div className="prose-dark max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                {message.content || ''}
              </ReactMarkdown>
              {isStreaming && (
                <span className="inline-block w-2 h-4 bg-teal-400 animate-pulse ml-0.5 rounded-sm" />
              )}
            </div>
          )}
        </div>

        {/* Footer row */}
        <div className={`flex items-center gap-1.5 mt-1 px-1 ${isUser ? 'flex-row-reverse' : ''}`}>
          {!isUser && !isLoading && !isStreaming && message.sources?.length > 0 && (
            <SourcesPanel sources={message.sources} />
          )}
          {!isLoading && !isStreaming && message.content && (
            <CopyButton text={message.content} />
          )}
          {time && !isLoading && (
            <span className="text-xs text-[var(--text-muted)]">{time}</span>
          )}
        </div>
      </div>
    </div>
  )
}
