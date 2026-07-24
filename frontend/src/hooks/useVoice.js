/**
 * useVoice — Web Speech API hook.
 * speak() / stopSpeaking() — TTS
 * useVoice() — STT with continuous wake-word support
 */

// ── TTS ───────────────────────────────────────────────────────────────────────
let _voices = []
function loadVoices() { _voices = window.speechSynthesis?.getVoices() || [] }
if (typeof window !== 'undefined') {
  loadVoices()
  window.speechSynthesis?.addEventListener('voiceschanged', loadVoices)
}

function getBestVoice() {
  const preferred = [
    'Google UK English Male',
    'Microsoft David - English (United States)',
    'Microsoft Mark - English (United States)',
    'Daniel', 'Alex',
  ]
  for (const name of preferred) {
    const v = _voices.find(v => v.name === name)
    if (v) return v
  }
  return _voices.find(v => v.lang?.startsWith('en')) || _voices[0] || null
}

export function speak(text, { rate = 0.88, pitch = 0.78, volume = 1, onEnd, onStart } = {}) {
  if (!window.speechSynthesis || !text) return
  window.speechSynthesis.cancel()

  // Strip markdown
  const clean = text
    .replace(/#{1,6}\s/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`{1,3}([\s\S]*?)`{1,3}/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[-*•]\s/g, '')
    .replace(/\n+/g, ' ')
    .trim()
    .slice(0, 1500)

  const utt = new SpeechSynthesisUtterance(clean)
  utt.voice  = getBestVoice()
  utt.rate   = rate
  utt.pitch  = pitch
  utt.volume = volume
  utt.onstart = onStart || null
  utt.onend   = onEnd  || null
  window.speechSynthesis.speak(utt)
}

export function stopSpeaking() { window.speechSynthesis?.cancel() }
export function isSpeaking()   { return window.speechSynthesis?.speaking || false }

// ── STT hook ──────────────────────────────────────────────────────────────────
import { useRef, useState, useCallback, useEffect } from 'react'

export const WAKE_WORDS = ['jarvis', 'hey jarvis', 'ok jarvis', 'hi jarvis']

export function useVoice({ onFinalTranscript, onWakeWord, onError, continuous = false } = {}) {
  const [listening, setListening]   = useState(false)
  const [supported, setSupported]   = useState(false)
  const [transcript, setTranscript] = useState('')
  const recRef = useRef(null)
  const cbRefs = useRef({ onFinalTranscript, onWakeWord, onError })

  // Keep callbacks current without re-creating the recognition object
  useEffect(() => { cbRefs.current = { onFinalTranscript, onWakeWord, onError } })

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return
    setSupported(true)

    const rec = new SR()
    rec.lang           = 'en-US'
    rec.interimResults = true
    rec.continuous     = continuous
    rec.maxAlternatives = 1

    rec.onresult = (e) => {
      let interim = '', final = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) final += t
        else interim += t
      }

      const text = (final || interim).trim()
      setTranscript(text)
      cbRefs.current.onFinalTranscript?.(final || interim)
    }

    rec.onerror = (e) => {
      if (e.error === 'no-speech') return
      if (e.error === 'not-allowed') {
        cbRefs.current.onError?.('Microphone permission denied. Please allow mic access in your browser.')
        setListening(false)
        return
      }
      cbRefs.current.onError?.(e.error)
    }

    rec.onend = () => {
      if (continuous) { try { rec.start() } catch { setListening(false) } }
      else { setListening(false); setTranscript('') }
    }

    recRef.current = rec
    return () => {
      rec.onend = null
      try { rec.stop() } catch { /* ignore */ }
    }
  }, [continuous])

  const startListening = useCallback(() => {
    if (!recRef.current || listening) return
    try { recRef.current.start(); setListening(true); setTranscript('') }
    catch (e) { cbRefs.current.onError?.('Could not start mic: ' + e.message) }
  }, [listening])

  const stopListening = useCallback(() => {
    if (!recRef.current) return
    recRef.current.onend = null
    try { recRef.current.stop() } catch { /* ignore */ }
    setListening(false)
    setTranscript('')
    // restore onend for future use
    setTimeout(() => {
      if (recRef.current) {
        recRef.current.onend = () => {
          if (continuous) { try { recRef.current.start() } catch { setListening(false) } }
          else { setListening(false); setTranscript('') }
        }
      }
    }, 100)
  }, [continuous])

  const toggleListening = useCallback(() => {
    if (listening) stopListening(); else startListening()
  }, [listening, startListening, stopListening])

  return { listening, supported, transcript, startListening, stopListening, toggleListening }
}
