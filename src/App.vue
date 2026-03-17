<template>
  <div class="game-wrapper">
    <div class="bg-grid" />
    <div class="bg-vignette" />

    <!-- Title -->
    <header class="header">
      <div class="header-inner">
        <span class="star">★</span>
        <h1 class="title">LUCKY <span class="accent">SEVEN</span></h1>
        <span class="star">★</span>
      </div>
      <div class="sub">5-REEL NEON SLOT · 5 PAYLINES</div>
    </header>

    <!-- Payline legend -->
    <div class="payline-legend">
      <span
        v-for="(pl, i) in PAYLINES"
        :key="i"
        class="pl-badge"
        :class="{ 'pl-active': lastWinLine === i }"
        :style="{ '--c': pl.color }"
      >{{ pl.label }}</span>
    </div>

    <!-- Three.js canvas -->
    <div class="canvas-wrap" ref="canvasWrap">
      <canvas ref="threeCanvas" class="three-canvas" />
      <Transition name="flash">
        <div v-if="messageType === 'jackpot' && !spinning" class="win-flash" />
      </Transition>
    </div>

    <!-- HUD -->
    <div class="hud">
      <div class="hud-block">
        <span class="label">CREDITS</span>
        <span class="value" :class="{ danger: credits < 50 }">{{ credits.toLocaleString() }}</span>
      </div>
      <div class="hud-block center-block">
        <span class="label">BET</span>
        <div class="bet-row">
          <button class="adj" @click="setBet(bet - 10)" :disabled="spinning || bet <= 10">−</button>
          <span class="value bet-val">{{ bet }}</span>
          <button class="adj" @click="setBet(bet + 10)" :disabled="spinning || bet >= credits">+</button>
        </div>
        <div class="presets">
          <button v-for="p in [10,50,100,500]" :key="p"
            class="preset" :class="{ on: bet === p }"
            @click="setBet(p)" :disabled="spinning">{{ p }}</button>
        </div>
      </div>
      <div class="hud-block right-block">
        <span class="label">TOTAL WON</span>
        <span class="value won">{{ totalWon.toLocaleString() }}</span>
      </div>
    </div>

    <!-- Message -->
    <div class="msg-bar" :class="`t-${messageType}`">
      <span class="msg-text">{{ message }}</span>
    </div>

    <!-- Spin -->
    <div class="spin-area">
      <button
        class="spin-btn"
        :class="{ active: !spinning, busy: spinning }"
        @click="handleSpin"
        :disabled="spinning"
      >
        <span class="spin-inner">
          <span class="spin-lbl">{{ spinning ? 'SPINNING' : 'SPIN' }}</span>
          <span v-if="spinning" class="dots">
            <span v-for="d in 3" :key="d" :style="`animation-delay:${(d-1)*.2}s`" />
          </span>
        </span>
      </button>
      <div class="footer-stats">
        <span>SPINS: {{ stats.spins }}</span>
        <span>WINS: {{ stats.wins }}</span>
        <span>BEST: {{ stats.biggestWin }}</span>
      </div>
    </div>

    <!-- Paytable -->
    <button class="pt-toggle" @click="showPt = !showPt">PAY TABLE</button>

    <Transition name="slide">
      <div v-if="showPt" class="pt-overlay" @click.self="showPt = false">
        <div class="pt-panel">
          <div class="pt-title">PAY TABLE</div>
          <div class="pt-section-title">PAYLINES</div>
          <div class="pt-lines">
            <div v-for="(pl, i) in PAYLINES" :key="i" class="pt-line-row"
              :style="{ '--c': pl.color }">
              <span class="pt-line-label">{{ pl.label }}</span>
            </div>
          </div>
          <div class="pt-section-title" style="margin-top:12px">WINS</div>
          <div class="pt-grid">
            <div class="pt-row header-row"><span>COMBO</span><span>PAYOUT</span></div>
            <div class="pt-row" v-for="r in paytableRows" :key="r.label">
              <span>{{ r.label }}</span>
              <span class="mult" :class="`t${r.tier}`">×{{ r.multiplier }}</span>
            </div>
          </div>
          <button class="close-btn" @click="showPt = false">✕ CLOSE</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, nextTick } from 'vue'
import { SlotScene } from './three/SlotScene.js'
import { useSlotMachine } from './composables/useSlotMachine.js'
import { playClick, playReelStop, startReelSpin, stopReelSpin, playWin } from './sound/AudioEngine.js'

const threeCanvas = ref(null)
const canvasWrap  = ref(null)
const showPt      = ref(false)
let scene = null

const {
  credits, bet, spinning, message, messageType,
  totalWon, stats, lastWinLine,
  setBet, spin,
  SYMBOLS, PAYLINES,
} = useSlotMachine()

const paytableRows = [
  { label: '7 × 5',         multiplier: 200, tier: 3 },
  { label: '💎 × 5',        multiplier: 100, tier: 3 },
  { label: '7 × 4',         multiplier:  50, tier: 3 },
  { label: '🔔 × 5',        multiplier:  40, tier: 2 },
  { label: '💎 × 4',        multiplier:  30, tier: 2 },
  { label: '⭐ × 5',        multiplier:  25, tier: 2 },
  { label: '🍒 × 5',        multiplier:  20, tier: 2 },
  { label: 'BAR × 5',       multiplier:  15, tier: 2 },
  { label: '🍋 × 5',        multiplier:  12, tier: 1 },
  { label: '🔔 × 4',        multiplier:  10, tier: 1 },
  { label: 'ANY × 5',       multiplier:   8, tier: 1 },
  { label: '7 × 3',         multiplier:   5, tier: 1 },
  { label: '💎 × 3',        multiplier:   4, tier: 1 },
  { label: 'ANY × 4',       multiplier:   3, tier: 1 },
  { label: 'ANY × 3',       multiplier:   2, tier: 1 },
]

// Track previous spinning state for sound events
let wasSpinning = false
let reelSoundStarted = [false, false, false, false, false]

function handleSpin() {
  if (!scene || spinning.value) return
  playClick()
  spin(scene)
}

// Watch spinning to trigger sounds
import { watch } from 'vue'
watch(spinning, (isSpinning) => {
  if (isSpinning) {
    // Start reel sounds with staggered delay
    for (let i = 0; i < 5; i++) {
      setTimeout(() => startReelSpin(i), i * 80)
      reelSoundStarted[i] = true
    }
  } else {
    // Stop all reel sounds with staggered stop
    for (let i = 0; i < 5; i++) {
      setTimeout(() => { stopReelSpin(i); playReelStop(i) }, i * 120)
    }
    // Play win sound after all reels stop
    if (messageType.value === 'win' || messageType.value === 'jackpot') {
      const tier = messageType.value === 'jackpot' ? 3 : 2
      setTimeout(() => playWin(tier), 600)
    } else if (stats.wins > 0) {
      // small win check
      const lastMsg = message.value
      if (lastMsg && lastMsg.includes('+')) {
        setTimeout(() => playWin(1), 600)
      }
    }
  }
})

function onKey(e) {
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault()
    handleSpin()
  }
}

onMounted(async () => {
  await nextTick()
  // Extra tick to ensure flex layout is resolved
  await new Promise(r => requestAnimationFrame(r))

  if (threeCanvas.value) {
    scene = new SlotScene(threeCanvas.value)
    // Force resize after mounting
    window.dispatchEvent(new Event('resize'))
  }

  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  if (scene) scene.dispose()
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.game-wrapper {
  position: relative;
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: hidden;
  background: var(--dark);
}

/* ── Background ── */
.bg-grid {
  position: fixed; inset: 0; pointer-events: none;
  background-image:
    linear-gradient(rgba(255,215,0,0.025) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,215,0,0.025) 1px, transparent 1px);
  background-size: 50px 50px;
}
.bg-vignette {
  position: fixed; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse at center, transparent 35%, rgba(0,0,0,0.9) 100%);
}

/* ── Header ── */
.header { z-index: 10; text-align: center; padding: 6px 0 2px; flex-shrink: 0; }
.header-inner { display: flex; align-items: center; justify-content: center; gap: 14px; }
.star {
  font-size: 20px; color: var(--gold);
  filter: drop-shadow(0 0 8px var(--gold));
  animation: starPulse 1.8s ease-in-out infinite alternate;
}
@keyframes starPulse {
  from { filter: drop-shadow(0 0 6px var(--gold)); }
  to   { filter: drop-shadow(0 0 18px var(--gold)); }
}
.title {
  font-family: var(--font-display);
  font-size: clamp(24px, 4.5vw, 48px);
  letter-spacing: .15em; color: var(--text-primary); line-height: 1;
}
.accent {
  color: var(--gold);
  text-shadow: 0 0 18px var(--gold), 0 0 40px var(--gold-dim);
}
.sub {
  font-family: var(--font-hud); font-size: 9px; letter-spacing: .35em;
  color: var(--neon-blue); opacity: .65; margin-top: 1px;
}

/* ── Payline legend ── */
.payline-legend {
  display: flex; gap: 6px; flex-wrap: wrap; justify-content: center;
  padding: 4px 12px; flex-shrink: 0;
}
.pl-badge {
  font-family: var(--font-hud); font-size: 9px; letter-spacing: .1em;
  padding: 3px 7px; border: 1px solid rgba(255,255,255,0.1);
  border-radius: 3px; color: var(--c, #888);
  transition: all .3s;
}
.pl-badge.pl-active {
  border-color: var(--c);
  background: rgba(255,255,255,0.08);
  text-shadow: 0 0 8px var(--c);
  box-shadow: 0 0 10px var(--c);
}

/* ── Canvas ── */
.canvas-wrap {
  position: relative; flex: 1; width: 100%;
  max-width: 1100px; min-height: 0;
}
.three-canvas { display: block; width: 100%; height: 100%; }
.win-flash {
  position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse at center, rgba(255,215,0,.28), transparent 70%);
  animation: flashPulse .28s ease-in-out 6 alternate;
}
@keyframes flashPulse {
  from { opacity: 0; } to { opacity: 1; }
}

/* ── HUD ── */
.hud {
  display: flex; align-items: flex-start; justify-content: space-between;
  width: 100%; max-width: 1100px; padding: 6px 18px; flex-shrink: 0;
  background: linear-gradient(to bottom, rgba(8,8,18,.9), rgba(8,8,18,.55));
  border-top: 1px solid var(--dark-border);
  border-bottom: 1px solid var(--dark-border);
}
.hud-block { display: flex; flex-direction: column; gap: 2px; min-width: 110px; }
.center-block { align-items: center; flex: 1; }
.right-block { align-items: flex-end; }
.label { font-family: var(--font-hud); font-size: 9px; letter-spacing: .28em; color: var(--text-dim); }
.value {
  font-family: var(--font-hud); font-size: clamp(16px, 2.8vw, 24px);
  font-weight: 700; color: var(--gold);
  text-shadow: 0 0 10px var(--gold-dim); line-height: 1;
}
.value.danger { animation: dangerPulse .45s ease infinite alternate; }
@keyframes dangerPulse {
  from { color: var(--gold); }
  to   { color: var(--neon-red); text-shadow: 0 0 10px var(--neon-red); }
}
.won { color: var(--neon-green); text-shadow: 0 0 8px var(--neon-green); }

.bet-row { display: flex; align-items: center; gap: 8px; }
.adj {
  width: 26px; height: 26px; background: var(--dark-surface);
  border: 1px solid var(--dark-border); color: var(--text-primary);
  font-size: 17px; cursor: pointer; border-radius: 3px; transition: .15s;
  font-family: var(--font-mono); line-height: 1;
}
.adj:hover:not(:disabled) { background: var(--gold); color: var(--dark); border-color: var(--gold); }
.adj:disabled { opacity: .3; cursor: not-allowed; }
.bet-val { min-width: 52px; text-align: center; }

.presets { display: flex; gap: 5px; margin-top: 3px; }
.preset {
  padding: 2px 7px; background: var(--dark-surface);
  border: 1px solid var(--dark-border); color: var(--text-dim);
  font-family: var(--font-hud); font-size: 9px; cursor: pointer;
  border-radius: 3px; transition: .15s;
}
.preset.on, .preset:hover:not(:disabled) {
  background: rgba(255,215,0,.12); border-color: var(--gold); color: var(--gold);
}
.preset:disabled { opacity: .3; cursor: not-allowed; }

/* ── Message ── */
.msg-bar {
  width: 100%; max-width: 1100px; padding: 4px 18px;
  text-align: center; flex-shrink: 0;
}
.msg-text {
  font-family: var(--font-hud); font-size: clamp(11px, 1.8vw, 15px);
  letter-spacing: .2em; font-weight: 700;
}
.t-idle .msg-text   { color: var(--text-dim); }
.t-win .msg-text    { color: var(--neon-green); text-shadow: 0 0 8px var(--neon-green); animation: msgFlash .35s ease 4; }
.t-jackpot .msg-text{ color: var(--gold); text-shadow: 0 0 20px var(--gold), 0 0 40px #B8960C; animation: msgFlash .22s ease infinite alternate; }
.t-lose .msg-text   { color: var(--neon-red); opacity: .65; }
@keyframes msgFlash { from { opacity: .5; } to { opacity: 1; } }

/* ── Spin area ── */
.spin-area {
  display: flex; flex-direction: column; align-items: center;
  gap: 6px; padding: 6px 0 10px; flex-shrink: 0;
}
.spin-btn {
  width: clamp(130px, 22vw, 190px); height: clamp(48px, 7vh, 64px);
  border: none; cursor: pointer; border-radius: 6px;
  overflow: hidden; transition: transform .1s; background: transparent;
}
.spin-btn.active {
  background: linear-gradient(135deg, #A07800, #FFD700, #A07800);
  box-shadow: 0 0 18px rgba(255,215,0,.55), 0 0 40px rgba(255,215,0,.2),
              inset 0 1px 0 rgba(255,255,255,.28);
}
.spin-btn.busy {
  background: linear-gradient(135deg, #141430, #222250);
  box-shadow: 0 0 10px rgba(0,212,255,.25);
  cursor: not-allowed;
}
.spin-btn.active:hover { transform: translateY(-2px);
  box-shadow: 0 4px 22px rgba(255,215,0,.65), 0 0 50px rgba(255,215,0,.3),
              inset 0 1px 0 rgba(255,255,255,.28); }
.spin-btn.active:active { transform: translateY(1px); }
.spin-inner {
  display: flex; align-items: center; justify-content: center;
  gap: 7px; height: 100%;
}
.spin-lbl {
  font-family: var(--font-display); font-size: clamp(20px, 3.5vw, 30px);
  letter-spacing: .2em; color: var(--dark);
}
.spin-btn.busy .spin-lbl { color: var(--neon-blue); text-shadow: 0 0 8px var(--neon-blue); }
.dots { display: flex; gap: 4px; }
.dots > span {
  width: 5px; height: 5px; border-radius: 50%;
  background: var(--neon-blue);
  animation: dotBounce .55s ease-in-out infinite alternate;
}
@keyframes dotBounce { from { transform: translateY(0); opacity: .35; } to { transform: translateY(-5px); opacity: 1; } }
.footer-stats { display: flex; gap: 18px; }
.footer-stats > span {
  font-family: var(--font-hud); font-size: 9px; letter-spacing: .12em; color: var(--text-dim);
}

/* ── Pay table toggle ── */
.pt-toggle {
  position: fixed; bottom: 14px; right: 14px;
  padding: 7px 12px; background: var(--dark-surface);
  border: 1px solid var(--dark-border); color: var(--text-dim);
  font-family: var(--font-hud); font-size: 9px; letter-spacing: .2em;
  cursor: pointer; border-radius: 4px; transition: .2s; z-index: 100;
}
.pt-toggle:hover { border-color: var(--gold); color: var(--gold); }

/* ── Paytable panel ── */
.pt-overlay {
  position: fixed; inset: 0; background: rgba(0,0,0,.78);
  display: flex; align-items: center; justify-content: center;
  z-index: 200; backdrop-filter: blur(4px);
}
.pt-panel {
  background: var(--dark-surface); border: 1px solid var(--dark-border);
  border-top: 3px solid var(--gold); padding: 24px 30px;
  min-width: 300px; max-height: 85vh; overflow-y: auto;
  box-shadow: 0 0 60px rgba(0,0,0,.9), 0 0 20px rgba(255,215,0,.08);
}
.pt-title {
  font-family: var(--font-display); font-size: 26px; letter-spacing: .3em;
  color: var(--gold); text-shadow: 0 0 14px #B8960C;
  text-align: center; margin-bottom: 16px;
}
.pt-section-title {
  font-family: var(--font-hud); font-size: 10px; letter-spacing: .3em;
  color: var(--text-dim); text-align: center; margin-bottom: 8px;
}
.pt-lines { display: flex; flex-direction: column; gap: 4px; }
.pt-line-row {
  padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,.04);
  font-family: var(--font-mono); font-size: 12px;
  color: var(--c, #888);
}
.pt-grid { display: flex; flex-direction: column; gap: 6px; }
.pt-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 5px 0; border-bottom: 1px solid var(--dark-border);
  font-family: var(--font-mono); font-size: 12px;
}
.header-row {
  color: var(--text-dim); font-size: 10px; letter-spacing: .2em;
  border-bottom: 1px solid var(--gold) !important;
}
.mult { font-family: var(--font-hud); font-weight: 700; font-size: 14px; }
.t1 { color: var(--neon-green); }
.t2 { color: var(--neon-blue); text-shadow: 0 0 6px var(--neon-blue); }
.t3 { color: var(--gold); text-shadow: 0 0 10px var(--gold); }
.close-btn {
  display: block; width: 100%; margin-top: 16px; padding: 9px;
  background: transparent; border: 1px solid var(--dark-border);
  color: var(--text-dim); font-family: var(--font-hud); font-size: 11px;
  letter-spacing: .18em; cursor: pointer; transition: .2s;
}
.close-btn:hover { border-color: var(--neon-red); color: var(--neon-red); }

/* ── Transitions ── */
.flash-enter-active, .flash-leave-active { transition: opacity .3s; }
.flash-enter-from, .flash-leave-to { opacity: 0; }
.slide-enter-active, .slide-leave-active { transition: all .22s ease; }
.slide-enter-from, .slide-leave-to { opacity: 0; transform: scale(.96); }

/* keyboard hint */
.game-wrapper::after {
  content: 'PRESS SPACE TO SPIN';
  position: fixed; bottom: 14px; left: 14px;
  font-family: var(--font-hud); font-size: 9px;
  letter-spacing: .2em; color: var(--text-dim); opacity: .3;
}
</style>
