/**
 * useSounds — synthesised UI sounds via Web Audio API.
 * No external files needed. All sounds are generated programmatically.
 *
 * Sounds:
 *  send    — soft "pop" when user sends a message
 *  receive — gentle chime when AI response arrives
 *  typing  — very subtle tick for each streaming token (throttled)
 *  success — pleasant rising tone for uploads/eval complete
 *  error   — low double-thud for errors
 *  click   — tiny tap for button clicks
 */

let ctx = null

function getCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)()
  // Resume if suspended (browser autoplay policy)
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function playTone({ freq = 440, freq2, type = 'sine', gain = 0.18, duration = 0.12, delay = 0, attack = 0.005, decay = 0.08 } = {}) {
  try {
    const c   = getCtx()
    const osc = c.createOscillator()
    const env = c.createGain()

    osc.connect(env)
    env.connect(c.destination)

    osc.type = type
    osc.frequency.setValueAtTime(freq, c.currentTime + delay)

    // Optional frequency sweep
    if (freq2) {
      osc.frequency.linearRampToValueAtTime(freq2, c.currentTime + delay + duration)
    }

    // Envelope
    env.gain.setValueAtTime(0, c.currentTime + delay)
    env.gain.linearRampToValueAtTime(gain, c.currentTime + delay + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + delay + duration)

    osc.start(c.currentTime + delay)
    osc.stop(c.currentTime + delay + duration + 0.05)
  } catch {
    // Silently ignore if audio isn't available
  }
}

// ── Individual sounds ─────────────────────────────────────────────────────────

export function soundSend() {
  // Soft upward pop
  playTone({ freq: 520, freq2: 780, type: 'sine', gain: 0.15, duration: 0.14, attack: 0.004 })
}

export function soundReceive() {
  // Two-note chime: low then high
  playTone({ freq: 660, type: 'sine', gain: 0.12, duration: 0.18, delay: 0.0 })
  playTone({ freq: 880, type: 'sine', gain: 0.10, duration: 0.22, delay: 0.12 })
}

export function soundSuccess() {
  // Three rising notes
  playTone({ freq: 523, type: 'sine', gain: 0.13, duration: 0.15, delay: 0.00 })
  playTone({ freq: 659, type: 'sine', gain: 0.13, duration: 0.15, delay: 0.13 })
  playTone({ freq: 784, type: 'sine', gain: 0.13, duration: 0.22, delay: 0.26 })
}

export function soundError() {
  // Low descending thud
  playTone({ freq: 220, freq2: 150, type: 'sawtooth', gain: 0.10, duration: 0.18, delay: 0.00 })
  playTone({ freq: 180, freq2: 120, type: 'sawtooth', gain: 0.08, duration: 0.18, delay: 0.20 })
}

export function soundClick() {
  // Tiny clean tap
  playTone({ freq: 1000, type: 'sine', gain: 0.07, duration: 0.05, attack: 0.002 })
}

// Throttle typing sound — max 1 per 120ms so it doesn't become noise
let lastTypingAt = 0
export function soundTyping() {
  const now = Date.now()
  if (now - lastTypingAt < 120) return
  lastTypingAt = now
  playTone({ freq: 900, type: 'sine', gain: 0.04, duration: 0.04, attack: 0.002 })
}

// ── React hook ────────────────────────────────────────────────────────────────

export function useSounds() {
  return { soundSend, soundReceive, soundSuccess, soundError, soundClick, soundTyping }
}
