import { ref } from 'vue'

const MUTE_KEY = 'strike-muted'

let savedMuted = false
try {
  savedMuted = localStorage.getItem(MUTE_KEY) === 'true'
} catch (_e) {}

const isMuted = ref<boolean>(savedMuted)
let audioCtx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (isMuted.value || typeof window === 'undefined') return null
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (Ctx) {
      audioCtx = new Ctx()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.08, delay = 0) {
  const ctx = getCtx()
  if (!ctx) return

  const start = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freq, start)

  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(start)
  osc.stop(start + duration + 0.02)
}

export function useSound() {
  const toggleMute = () => {
    isMuted.value = !isMuted.value
    try {
      localStorage.setItem(MUTE_KEY, String(isMuted.value))
    } catch (_e) {}
  }

  const playDiceRoll = (count = 1) => {
    const hits = Math.min(6, Math.max(2, count + 1))
    for (let i = 0; i < hits; i++) {
      const freq = 260 + Math.random() * 240
      playTone(freq, 0.045, 'triangle', 0.07, i * 0.055)
    }
  }

  const playImpact = () => {
    playTone(140, 0.09, 'sawtooth', 0.06, 0)
    playTone(380, 0.06, 'triangle', 0.07, 0.04)
  }

  const playXDestroy = () => {
    const ctx = getCtx()
    if (!ctx) return
    const start = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(340, start)
    osc.frequency.exponentialRampToValueAtTime(90, start + 0.22)
    gain.gain.setValueAtTime(0.07, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.25)
  }

  const playMatch = (count = 2) => {
    const base = [523.25, 659.25, 783.99, 1046.5]
    const notes = Math.min(4, Math.max(2, count))
    for (let i = 0; i < notes; i++) {
      playTone(base[i], 0.18, 'sine', 0.09, i * 0.065)
    }
  }

  const playTurnPing = () => {
    playTone(587.33, 0.1, 'sine', 0.06, 0)
    playTone(880, 0.15, 'sine', 0.06, 0.07)
  }

  const playEliminated = () => {
    playTone(220, 0.18, 'triangle', 0.07, 0)
    playTone(146.83, 0.3, 'triangle', 0.07, 0.15)
  }

  const playVictory = () => {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((n, idx) => {
      playTone(n, 0.24, 'triangle', 0.08, idx * 0.08)
    })
  }

  const playClack = (impactSpeed = 3.5, isDieVsDie = false) => {
    const intensity = Math.max(0.25, Math.min(1.0, impactSpeed / 9))
    const baseFreq = isDieVsDie
      ? 920 + Math.random() * 280
      : 340 + Math.random() * 140
    playTone(baseFreq, isDieVsDie ? 0.032 : 0.045, isDieVsDie ? 'triangle' : 'sine', 0.035 + intensity * 0.055, 0)
    if (isDieVsDie) {
      playTone(baseFreq * 1.48, 0.022, 'sine', 0.025 + intensity * 0.03, 0.006)
    }
  }

  return {
    isMuted,
    toggleMute,
    playDiceRoll,
    playClack,
    playImpact,
    playXDestroy,
    playMatch,
    playTurnPing,
    playEliminated,
    playVictory
  }
}
