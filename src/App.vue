<template>
  <div class="game-wrapper">
    <!-- Background ambiance -->
    <div class="bg-grid" />
    <div class="bg-vignette" />

    <!-- Title marquee -->
    <header class="header">
      <div class="header-inner">
        <span class="title-star">★</span>
        <h1 class="title">LUCKY <span class="title-accent">SEVEN</span></h1>
        <span class="title-star">★</span>
      </div>
      <div class="header-sub">3D NEON SLOT MACHINE</div>
    </header>

    <!-- Three.js canvas -->
    <div class="canvas-wrap" ref="canvasWrap">
      <canvas ref="threeCanvas" class="three-canvas" />
      <!-- Win flash overlay -->
      <Transition name="flash">
        <div
          v-if="messageType === 'jackpot' && !spinning"
          class="win-flash-overlay"
        />
      </Transition>
    </div>

    <!-- HUD -->
    <div class="hud">
      <div class="hud-block">
        <span class="hud-label">CREDITS</span>
        <span class="hud-value" :class="{ pulse: credits < 100 }">
          {{ credits.toLocaleString() }}
        </span>
      </div>
      <div class="hud-block hud-center">
        <span class="hud-label">BET</span>
        <div class="bet-controls">
          <button class="bet-btn" @click="setBet(bet - 10)" :disabled="spinning || bet <= 10">−</button>
          <span class="hud-value bet-value">{{ bet }}</span>
          <button class="bet-btn" @click="setBet(bet + 10)" :disabled="spinning || bet >= credits">+</button>
        </div>
        <div class="bet-presets">
          <button
            v-for="preset in [10, 50, 100, 500]"
            :key="preset"
            class="preset-btn"
            :class="{ active: bet === preset }"
            @click="setBet(preset)"
            :disabled="spinning"
          >{{ preset }}</button>
        </div>
      </div>
      <div class="hud-block hud-right">
        <span class="hud-label">TOTAL WON</span>
        <span class="hud-value won-value">{{ totalWon.toLocaleString() }}</span>
      </div>
    </div>

    <!-- Message bar -->
    <div class="message-bar" :class="`msg-${messageType}`">
      <span class="message-text">{{ message }}</span>
    </div>

    <!-- Spin button -->
    <div class="spin-area">
      <button
        class="spin-btn"
        :class="{ 'spin-btn--active': !spinning, 'spin-btn--spinning': spinning }"
        @click="handleSpin"
        :disabled="spinning"
      >
        <span class="spin-btn-inner">
          <span class="spin-label">{{ spinning ? 'SPINNING' : 'SPIN' }}</span>
          <span class="spin-dots" v-if="spinning">
            <span v-for="i in 3" :key="i" class="dot" :style="`animation-delay:${(i-1)*0.2}s`" />
          </span>
        </span>
      </button>
      <div class="spin-footer">
        <span class="stat">SPINS: {{ stats.spins }}</span>
        <span class="stat">WINS: {{ stats.wins }}</span>
        <span class="stat">BEST: {{ stats.biggestWin }}</span>
      </div>
    </div>

    <!-- Paytable toggle -->
    <button class="paytable-toggle" @click="showPaytable = !showPaytable">
      PAY TABLE
    </button>

    <!-- Paytable overlay -->
    <Transition name="slide">
      <div v-if="showPaytable" class="paytable-overlay" @click.self="showPaytable = false">
        <div class="paytable-panel">
          <div class="paytable-title">PAY TABLE</div>
          <div class="paytable-grid">
            <div class="pt-row header-row">
              <span>COMBINATION</span>
              <span>PAYOUT</span>
            </div>
            <div class="pt-row" v-for="row in paytableDisplay" :key="row.label">
              <span class="pt-combo">{{ row.combo }}</span>
              <span class="pt-mult" :class="`tier-${row.tier}`">×{{ row.multiplier }}</span>
            </div>
          </div>
          <button class="close-btn" @click="showPaytable = false">✕ CLOSE</button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { SlotScene } from './three/SlotScene.js'
import { useSlotMachine } from './composables/useSlotMachine.js'

const threeCanvas = ref(null)
const canvasWrap = ref(null)
const showPaytable = ref(false)

let scene = null

const {
  credits, bet, spinning, message, messageType,
  lastResults, totalWon, spinCount, stats,
  setBet, spin, SYMBOLS
} = useSlotMachine()

const paytableDisplay = [
  { combo: '7  7  7',  multiplier: 100, tier: 3 },
  { combo: '💎 💎 💎', multiplier: 50,  tier: 3 },
  { combo: '🔔 🔔 🔔', multiplier: 20,  tier: 2 },
  { combo: '🍒 🍒 🍒', multiplier: 15,  tier: 2 },
  { combo: 'BAR BAR BAR', multiplier: 10, tier: 2 },
  { combo: '🍋 🍋 🍋', multiplier: 8,   tier: 1 },
  { combo: '7  7  ANY', multiplier: 5,  tier: 1 },
  { combo: 'X  X  ANY', multiplier: 2,  tier: 1 },
]

function handleSpin() {
  if (!scene || spinning.value) return
  spin(scene)
}

onMounted(() => {
  if (threeCanvas.value) {
    scene = new SlotScene(threeCanvas.value)
  }

  // Keyboard shortcut: Space to spin
  window.addEventListener('keydown', onKey)
})

function onKey(e) {
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault()
    handleSpin()
  }
}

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
  position: fixed;
  inset: 0;
  background-image:
    linear-gradient(rgba(255,215,0,0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,215,0,0.03) 1px, transparent 1px);
  background-size: 40px 40px;
  pointer-events: none;
}

.bg-vignette {
  position: fixed;
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.85) 100%);
  pointer-events: none;
}

/* ── Header ── */
.header {
  position: relative;
  z-index: 10;
  text-align: center;
  padding: 10px 0 4px;
  flex-shrink: 0;
}

.header-inner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.title-star {
  font-size: 22px;
  color: var(--gold);
  filter: drop-shadow(0 0 8px var(--gold));
  animation: starPulse 2s ease-in-out infinite alternate;
}

@keyframes starPulse {
  from { opacity: 0.6; }
  to   { opacity: 1; filter: drop-shadow(0 0 16px var(--gold)); }
}

.title {
  font-family: var(--font-display);
  font-size: clamp(28px, 5vw, 52px);
  letter-spacing: 0.15em;
  color: var(--text-primary);
  line-height: 1;
}

.title-accent {
  color: var(--gold);
  text-shadow: 0 0 20px var(--gold), 0 0 40px var(--gold-dim);
}

.header-sub {
  font-family: var(--font-hud);
  font-size: 10px;
  letter-spacing: 0.4em;
  color: var(--neon-blue);
  opacity: 0.7;
  margin-top: 2px;
}

/* ── Canvas ── */
.canvas-wrap {
  position: relative;
  flex: 1;
  width: 100%;
  max-width: 900px;
  min-height: 0;
}

.three-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.win-flash-overlay {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at center, rgba(255,215,0,0.3), transparent 70%);
  pointer-events: none;
  animation: flashPulse 0.3s ease-in-out 4 alternate;
}

@keyframes flashPulse {
  from { opacity: 0; }
  to   { opacity: 1; }
}

/* ── HUD ── */
.hud {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  width: 100%;
  max-width: 900px;
  padding: 8px 20px;
  flex-shrink: 0;
  background: linear-gradient(to bottom, rgba(10,10,20,0.9), rgba(10,10,20,0.6));
  border-top: 1px solid var(--dark-border);
  border-bottom: 1px solid var(--dark-border);
}

.hud-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 120px;
}

.hud-center {
  align-items: center;
  flex: 1;
}

.hud-right {
  align-items: flex-end;
}

.hud-label {
  font-family: var(--font-hud);
  font-size: 9px;
  letter-spacing: 0.3em;
  color: var(--text-dim);
}

.hud-value {
  font-family: var(--font-hud);
  font-size: clamp(18px, 3vw, 26px);
  font-weight: 700;
  color: var(--gold);
  text-shadow: 0 0 12px var(--gold-dim);
  line-height: 1;
}

.hud-value.pulse {
  animation: creditPulse 0.5s ease-in-out infinite alternate;
}

@keyframes creditPulse {
  from { color: var(--gold); }
  to   { color: var(--neon-red); text-shadow: 0 0 12px var(--neon-red); }
}

.won-value {
  color: var(--neon-green);
  text-shadow: 0 0 10px var(--neon-green);
}

/* Bet controls */
.bet-controls {
  display: flex;
  align-items: center;
  gap: 10px;
}

.bet-btn {
  width: 28px;
  height: 28px;
  background: var(--dark-surface);
  border: 1px solid var(--dark-border);
  color: var(--text-primary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.15s;
  font-family: var(--font-mono);
}

.bet-btn:hover:not(:disabled) {
  background: var(--gold);
  color: var(--dark);
  border-color: var(--gold);
}

.bet-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.bet-value {
  font-size: 22px;
  min-width: 60px;
  text-align: center;
}

.bet-presets {
  display: flex;
  gap: 6px;
  margin-top: 4px;
}

.preset-btn {
  padding: 3px 8px;
  background: var(--dark-surface);
  border: 1px solid var(--dark-border);
  color: var(--text-dim);
  font-family: var(--font-hud);
  font-size: 10px;
  cursor: pointer;
  border-radius: 3px;
  transition: all 0.15s;
  letter-spacing: 0.05em;
}

.preset-btn.active,
.preset-btn:hover:not(:disabled) {
  background: rgba(255,215,0,0.15);
  border-color: var(--gold);
  color: var(--gold);
}

.preset-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

/* ── Message bar ── */
.message-bar {
  width: 100%;
  max-width: 900px;
  padding: 6px 20px;
  text-align: center;
  flex-shrink: 0;
  transition: all 0.3s;
}

.message-text {
  font-family: var(--font-hud);
  font-size: clamp(12px, 2vw, 16px);
  letter-spacing: 0.2em;
  font-weight: 700;
}

.msg-idle .message-text   { color: var(--text-dim); }
.msg-win .message-text    { color: var(--neon-green); text-shadow: 0 0 10px var(--neon-green); animation: msgFlash 0.4s ease 3; }
.msg-jackpot .message-text{ color: var(--gold); text-shadow: 0 0 20px var(--gold), 0 0 40px var(--gold); animation: msgFlash 0.25s ease infinite alternate; }
.msg-lose .message-text   { color: var(--neon-red); opacity: 0.7; }

@keyframes msgFlash {
  from { opacity: 0.6; }
  to   { opacity: 1; }
}

/* ── Spin area ── */
.spin-area {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 8px 0 12px;
  flex-shrink: 0;
}

.spin-btn {
  position: relative;
  width: clamp(140px, 25vw, 200px);
  height: clamp(52px, 8vh, 68px);
  border: none;
  cursor: pointer;
  border-radius: 6px;
  overflow: hidden;
  transition: transform 0.1s;
  background: transparent;
}

.spin-btn--active {
  background: linear-gradient(135deg, #B8960C, #FFD700, #B8960C);
  box-shadow:
    0 0 20px rgba(255,215,0,0.5),
    0 0 40px rgba(255,215,0,0.2),
    inset 0 1px 0 rgba(255,255,255,0.3);
}

.spin-btn--spinning {
  background: linear-gradient(135deg, #1A1A2E, #2A2A4F);
  box-shadow: 0 0 10px rgba(0,212,255,0.3);
  cursor: not-allowed;
}

.spin-btn--active:hover {
  transform: translateY(-2px);
  box-shadow:
    0 4px 24px rgba(255,215,0,0.6),
    0 0 50px rgba(255,215,0,0.3),
    inset 0 1px 0 rgba(255,255,255,0.3);
}

.spin-btn--active:active {
  transform: translateY(1px);
}

.spin-btn-inner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 100%;
}

.spin-label {
  font-family: var(--font-display);
  font-size: clamp(22px, 4vw, 32px);
  letter-spacing: 0.2em;
  color: var(--dark);
}

.spin-btn--spinning .spin-label {
  color: var(--neon-blue);
  text-shadow: 0 0 10px var(--neon-blue);
}

.spin-dots {
  display: flex;
  gap: 4px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--neon-blue);
  animation: dotBounce 0.6s ease-in-out infinite alternate;
}

@keyframes dotBounce {
  from { transform: translateY(0); opacity: 0.4; }
  to   { transform: translateY(-6px); opacity: 1; }
}

.spin-footer {
  display: flex;
  gap: 20px;
}

.stat {
  font-family: var(--font-hud);
  font-size: 10px;
  letter-spacing: 0.15em;
  color: var(--text-dim);
}

/* ── Pay table toggle ── */
.paytable-toggle {
  position: fixed;
  bottom: 16px;
  right: 16px;
  padding: 8px 14px;
  background: var(--dark-surface);
  border: 1px solid var(--dark-border);
  color: var(--text-dim);
  font-family: var(--font-hud);
  font-size: 10px;
  letter-spacing: 0.2em;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.2s;
  z-index: 100;
}

.paytable-toggle:hover {
  border-color: var(--gold);
  color: var(--gold);
}

/* ── Paytable overlay ── */
.paytable-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
  backdrop-filter: blur(4px);
}

.paytable-panel {
  background: var(--dark-surface);
  border: 1px solid var(--dark-border);
  border-top: 3px solid var(--gold);
  padding: 28px 36px;
  min-width: 320px;
  box-shadow: 0 0 60px rgba(0,0,0,0.9), 0 0 20px rgba(255,215,0,0.1);
}

.paytable-title {
  font-family: var(--font-display);
  font-size: 28px;
  letter-spacing: 0.3em;
  color: var(--gold);
  text-shadow: 0 0 15px var(--gold-dim);
  text-align: center;
  margin-bottom: 20px;
}

.paytable-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pt-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
  border-bottom: 1px solid var(--dark-border);
  font-family: var(--font-mono);
  font-size: 13px;
}

.header-row {
  color: var(--text-dim);
  font-size: 11px;
  letter-spacing: 0.2em;
  border-bottom: 1px solid var(--gold) !important;
}

.pt-combo {
  color: var(--text-primary);
  font-size: 14px;
}

.pt-mult {
  font-family: var(--font-hud);
  font-weight: 700;
  font-size: 15px;
}

.tier-1 { color: var(--neon-green); }
.tier-2 { color: var(--neon-blue); text-shadow: 0 0 8px var(--neon-blue); }
.tier-3 { color: var(--gold); text-shadow: 0 0 12px var(--gold); }

.close-btn {
  display: block;
  width: 100%;
  margin-top: 20px;
  padding: 10px;
  background: transparent;
  border: 1px solid var(--dark-border);
  color: var(--text-dim);
  font-family: var(--font-hud);
  font-size: 12px;
  letter-spacing: 0.2em;
  cursor: pointer;
  transition: all 0.2s;
}

.close-btn:hover {
  border-color: var(--neon-red);
  color: var(--neon-red);
}

/* ── Transitions ── */
.flash-enter-active, .flash-leave-active { transition: opacity 0.3s; }
.flash-enter-from, .flash-leave-to { opacity: 0; }

.slide-enter-active, .slide-leave-active { transition: all 0.25s ease; }
.slide-enter-from, .slide-leave-to { opacity: 0; transform: scale(0.95); }

/* Keyboard hint */
.game-wrapper::after {
  content: 'PRESS SPACE TO SPIN';
  position: fixed;
  bottom: 16px;
  left: 16px;
  font-family: var(--font-hud);
  font-size: 9px;
  letter-spacing: 0.2em;
  color: var(--text-dim);
  opacity: 0.4;
}
</style>
