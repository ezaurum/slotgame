let _ctx = null

function ctx() {
  if (!_ctx) _ctx = new (window.AudioContext || window.webkitAudioContext)()
  if (_ctx.state === 'suspended') _ctx.resume()
  return _ctx
}

// White noise buffer (reused)
let _noiseBuffer = null
function noiseBuffer() {
  if (_noiseBuffer) return _noiseBuffer
  const c = ctx()
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  _noiseBuffer = buf
  return buf
}

// ── Spin reel sound ─────────────────────────────────────────────────────────
const _spinNodes = {}

export function startReelSpin(reelIdx) {
  const c = ctx()
  stopReelSpin(reelIdx)

  const gain = c.createGain()
  gain.gain.setValueAtTime(0, c.currentTime)
  gain.gain.linearRampToValueAtTime(0.08, c.currentTime + 0.15)

  // noise source
  const noise = c.createBufferSource()
  noise.buffer = noiseBuffer()
  noise.loop = true

  // bandpass filter (reel "whirr")
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 800 + reelIdx * 120
  bp.Q.value = 4

  noise.connect(bp)
  bp.connect(gain)
  gain.connect(c.destination)
  noise.start()

  _spinNodes[reelIdx] = { gain, noise }
}

export function stopReelSpin(reelIdx) {
  const n = _spinNodes[reelIdx]
  if (!n) return
  const c = ctx()
  n.gain.gain.setValueAtTime(n.gain.gain.value, c.currentTime)
  n.gain.gain.linearRampToValueAtTime(0, c.currentTime + 0.12)
  setTimeout(() => { try { n.noise.stop() } catch (_) {} }, 200)
  delete _spinNodes[reelIdx]
}

// ── Reel stop "thud" ─────────────────────────────────────────────────────────
export function playReelStop(reelIdx) {
  const c = ctx()
  const osc = c.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(140 + reelIdx * 18, c.currentTime)
  osc.frequency.exponentialRampToValueAtTime(60, c.currentTime + 0.12)

  const gain = c.createGain()
  gain.gain.setValueAtTime(0.25, c.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.18)

  osc.connect(gain)
  gain.connect(c.destination)
  osc.start()
  osc.stop(c.currentTime + 0.2)
}

// ── Win fanfare ───────────────────────────────────────────────────────────────
export function playWin(tier) {
  const c = ctx()
  const notes = tier >= 3
    ? [523, 659, 784, 1047, 1319]   // jackpot: full arpeggio
    : tier === 2
      ? [523, 659, 784]              // medium: triad
      : [523, 659]                   // small: two notes

  notes.forEach((freq, i) => {
    const osc = c.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = freq

    const gain = c.createGain()
    const t = c.currentTime + i * 0.11
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.18, t + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35)

    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.4)
  })
}

// ── Spin button click ─────────────────────────────────────────────────────────
export function playClick() {
  const c = ctx()
  const osc = c.createOscillator()
  osc.type = 'square'
  osc.frequency.value = 220

  const gain = c.createGain()
  gain.gain.setValueAtTime(0.1, c.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.06)

  osc.connect(gain)
  gain.connect(c.destination)
  osc.start()
  osc.stop(c.currentTime + 0.07)
}
