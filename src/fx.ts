// Lightweight iOS-safe confetti & subtle Web Audio chimes (mirrors Scores fx.js rules).

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const PIECES = ['#ddfa76', '#ff9b77', '#bcb1fc', '#ffd887', '#8fd8ea', '#2c9b7b', '#ffffff']
let stopActive: (() => void) | null = null

export function confetti(count = 56) {
  if (reduced() || document.hidden) return
  stopActive?.()
  const W = window.innerWidth
  const H = window.innerHeight
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5)
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:150;'
  canvas.width = W * ratio
  canvas.height = H * ratio
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(ratio, ratio)
  document.body.append(canvas)

  const force = Math.sqrt(H) * 48
  const pieces = Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0
    const angle = (left ? -1 : 1) * (0.14 + Math.random() * 0.48)
    const speed = force * (0.55 + Math.random() * 0.48)
    return {
      x: left ? -8 : W + 8,
      y: H * 0.84,
      vx: -Math.sin(angle) * speed * 0.78,
      vy: -Math.cos(angle) * speed,
      spin: Math.random() * 6,
      turn: (Math.random() - 0.5) * 11,
      size: 6 + Math.random() * 6,
      shape: i % 3,
      color: PIECES[i % PIECES.length],
      wait: (i % 4) * 0.05,
    }
  })

  let last = performance.now()
  let age = 0
  let stopped = false
  const stop = () => {
    stopped = true
    canvas.remove()
    if (stopActive === stop) stopActive = null
  }
  stopActive = stop
  const LIFE = 2.6

  const frame = (now: number) => {
    if (stopped) return
    const dt = Math.min(0.033, (now - last) / 1000)
    last = now
    age += dt
    if (age >= LIFE) return stop()
    ctx.clearRect(0, 0, W, H)
    ctx.globalAlpha = Math.min(1, (LIFE - age) / 0.55)
    for (const p of pieces) {
      if (age < p.wait) continue
      const drag = Math.exp(-1.5 * dt)
      p.vx *= drag
      p.vy = p.vy * drag + 880 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.spin += p.turn * dt
      if (p.y > H + 20) continue
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.spin)
      ctx.scale(1, Math.cos(p.spin * 1.7))
      ctx.fillStyle = p.color
      if (p.shape === 0) {
        ctx.beginPath()
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2)
        ctx.fill()
      } else if (p.shape === 1) {
        ctx.fillRect(-p.size * 0.45, -p.size * 0.7, p.size * 0.9, p.size * 1.4)
      } else {
        ctx.beginPath()
        ctx.moveTo(0, -p.size * 0.8)
        ctx.lineTo(p.size * 0.6, 0)
        ctx.lineTo(0, p.size * 0.8)
        ctx.lineTo(-p.size * 0.6, 0)
        ctx.fill()
      }
      ctx.restore()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  window.setTimeout(() => { if (!stopped) stop() }, 5000)
}

let audioCtx: AudioContext | null = null

export function chime(kind: 'pop' | 'goal' | 'water' = 'pop') {
  if (document.hidden) return
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    if (!audioCtx) audioCtx = new Ctx()
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
    const t = audioCtx.currentTime + 0.005
    const play = (freq: number, at: number, dur: number, gain = 0.055, toFreq?: number) => {
      if (!audioCtx) return
      const osc = audioCtx.createOscillator()
      const amp = audioCtx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, at)
      if (toFreq) osc.frequency.exponentialRampToValueAtTime(toFreq, at + dur)
      amp.gain.setValueAtTime(0.0001, at)
      amp.gain.linearRampToValueAtTime(gain, at + 0.012)
      amp.gain.exponentialRampToValueAtTime(0.0001, at + dur)
      osc.connect(amp)
      amp.connect(audioCtx.destination)
      osc.start(at)
      osc.stop(at + dur + 0.02)
    }
    if (kind === 'pop') play(520, t, 0.06, 0.04, 680)
    else if (kind === 'water') play(440, t, 0.08, 0.045, 760)
    else {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => play(f, t + i * 0.08, i === 3 ? 0.34 : 0.14, 0.06))
    }
  } catch { /* ignore when audio is unavailable */ }
}

/** Fires once per key per browser session so milestone celebrations never feel repetitive. */
export function celebrateOnce(key: string, count = 56) {
  try {
    if (sessionStorage.getItem(`manger.celebrated.${key}`)) return false
    sessionStorage.setItem(`manger.celebrated.${key}`, '1')
  } catch { /* ignore */ }
  chime('goal')
  confetti(count)
  return true
}
