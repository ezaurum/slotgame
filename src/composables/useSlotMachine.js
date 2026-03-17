import { ref, reactive } from 'vue'
import { SYMBOLS } from '../three/SlotScene.js'

// Payout table: [symbolIndex, symbolIndex, symbolIndex] → multiplier
// -1 means ANY symbol
const PAYTABLE = [
  // Jackpot: three 7s
  { match: [0, 0, 0], multiplier: 100, label: '🎰 JACKPOT!', tier: 3 },
  // Three diamonds
  { match: [3, 3, 3], multiplier: 50, label: '💎 BIG WIN!', tier: 3 },
  // Three bells
  { match: [2, 2, 2], multiplier: 20, label: '🔔 NICE!', tier: 2 },
  // Three cherries
  { match: [1, 1, 1], multiplier: 15, label: '🍒 SWEET!', tier: 2 },
  // Three BARs
  { match: [4, 4, 4], multiplier: 10, label: 'BAR BAR BAR', tier: 2 },
  // Three lemons
  { match: [5, 5, 5], multiplier: 8,  label: '🍋 CITRUS!', tier: 1 },
  // Any two 7s
  { match: [0, 0, -1], multiplier: 5,  label: 'TWO 7s', tier: 1 },
  { match: [0, -1, 0], multiplier: 5,  label: 'TWO 7s', tier: 1 },
  { match: [-1, 0, 0], multiplier: 5,  label: 'TWO 7s', tier: 1 },
  // Any two same symbols
  { match: [-2, -2, -1], multiplier: 2, label: 'TWO MATCH', tier: 1 },
  { match: [-2, -1, -2], multiplier: 2, label: 'TWO MATCH', tier: 1 },
  { match: [-1, -2, -2], multiplier: 2, label: 'TWO MATCH', tier: 1 },
]

function evaluate(results) {
  // -2 means "wildcard pair" — check if two specific symbols match
  for (const rule of PAYTABLE) {
    let matches = true
    let wildVal = -1

    for (let i = 0; i < 3; i++) {
      const ruleSlot = rule.match[i]

      if (ruleSlot === -1) {
        // any symbol ok
        continue
      } else if (ruleSlot === -2) {
        // wildcard pair: all -2 slots must match each other
        if (wildVal === -1) {
          wildVal = results[i]
        } else if (results[i] !== wildVal) {
          matches = false
          break
        }
      } else {
        // exact match required
        if (results[i] !== ruleSlot) {
          matches = false
          break
        }
      }
    }

    if (matches) return rule
  }

  return null
}

export function useSlotMachine() {
  const credits = ref(1000)
  const bet = ref(10)
  const spinning = ref(false)
  const message = ref('GOOD LUCK!')
  const messageType = ref('idle')  // idle | win | lose | jackpot
  const lastResults = ref(null)
  const totalWon = ref(0)
  const spinCount = ref(0)

  const stats = reactive({
    spins: 0,
    wins: 0,
    biggestWin: 0,
  })

  function setBet(amount) {
    if (spinning.value) return
    bet.value = Math.max(10, Math.min(amount, credits.value))
  }

  function spin(scene) {
    if (spinning.value) return
    if (credits.value < bet.value) {
      message.value = 'INSUFFICIENT CREDITS'
      messageType.value = 'lose'
      return
    }

    credits.value -= bet.value
    spinning.value = true
    stats.spins++
    spinCount.value++
    message.value = 'SPINNING...'
    messageType.value = 'idle'

    scene.spin((results) => {
      spinning.value = false
      lastResults.value = results

      const winRule = evaluate(results)

      if (winRule) {
        const won = bet.value * winRule.multiplier
        credits.value += won
        totalWon.value += won
        stats.wins++
        if (won > stats.biggestWin) stats.biggestWin = won

        message.value = `${winRule.label} +${won}`
        messageType.value = winRule.tier >= 3 ? 'jackpot' : 'win'
        scene.triggerWin(winRule.tier)
      } else {
        message.value = `NO WIN — TRY AGAIN`
        messageType.value = 'lose'
      }

      // Auto-replenish
      if (credits.value < bet.value && credits.value < 10) {
        credits.value = 1000
        message.value = 'RELOADED — 1000 CREDITS'
        messageType.value = 'idle'
      }
    })
  }

  return {
    credits,
    bet,
    spinning,
    message,
    messageType,
    lastResults,
    totalWon,
    spinCount,
    stats,
    setBet,
    spin,
    SYMBOLS,
  }
}
