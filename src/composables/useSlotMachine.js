import { ref, reactive } from 'vue'
import { SYMBOLS, PAYLINES } from '../three/SlotScene.js'

// Payout table: consecutive matches from left across a payline
// sym: -1=any, otherwise specific SYMBOLS id
// minMatch: minimum consecutive symbols from reel 0
const PAYTABLE = [
  { sym:  0, minMatch: 5, multiplier: 200, label: '★ JACKPOT ★',    tier: 3 },
  { sym:  3, minMatch: 5, multiplier: 100, label: '💎 GRAND',        tier: 3 },
  { sym:  0, minMatch: 4, multiplier:  50, label: 'FOUR 7s',         tier: 3 },
  { sym:  2, minMatch: 5, multiplier:  40, label: '🔔🔔🔔🔔🔔',      tier: 2 },
  { sym:  3, minMatch: 4, multiplier:  30, label: 'FOUR 💎',         tier: 2 },
  { sym:  6, minMatch: 5, multiplier:  25, label: '⭐⭐⭐⭐⭐',       tier: 2 },
  { sym:  1, minMatch: 5, multiplier:  20, label: '🍒🍒🍒🍒🍒',      tier: 2 },
  { sym:  4, minMatch: 5, multiplier:  15, label: 'BAR×5',           tier: 2 },
  { sym:  5, minMatch: 5, multiplier:  12, label: '🍋🍋🍋🍋🍋',      tier: 1 },
  { sym:  2, minMatch: 4, multiplier:  10, label: 'FOUR 🔔',         tier: 1 },
  { sym: -1, minMatch: 5, multiplier:   8, label: '5 IN A ROW',      tier: 1 },
  { sym:  0, minMatch: 3, multiplier:   5, label: 'THREE 7s',        tier: 1 },
  { sym:  3, minMatch: 3, multiplier:   4, label: 'THREE 💎',        tier: 1 },
  { sym: -1, minMatch: 4, multiplier:   3, label: '4 IN A ROW',      tier: 1 },
  { sym: -1, minMatch: 3, multiplier:   2, label: '3 IN A ROW',      tier: 1 },
]

// Evaluate a single payline (array of 5 symbol ids)
function evalLine(lineSymbols) {
  for (const rule of PAYTABLE) {
    // Count consecutive matches from left
    let match = 0
    for (let i = 0; i < lineSymbols.length; i++) {
      if (rule.sym === -1 || lineSymbols[i] === rule.sym) {
        match++
      } else {
        break
      }
    }
    if (match >= rule.minMatch) {
      return { ...rule, match }
    }
  }
  return null
}

// Evaluate all 5 paylines, return the best win
function evaluate(grid) {
  // grid[reelIdx][row]
  let bestWin  = null
  let bestLine = -1

  PAYLINES.forEach((payline, li) => {
    const lineSymbols = payline.rows.map((row, ri) => grid[ri][row])
    const win = evalLine(lineSymbols)
    if (win) {
      if (!bestWin || win.multiplier > bestWin.multiplier) {
        bestWin  = win
        bestLine = li
      }
    }
  })

  return bestWin ? { win: bestWin, lineIdx: bestLine } : null
}

export function useSlotMachine() {
  const credits    = ref(1000)
  const bet        = ref(10)
  const spinning   = ref(false)
  const message    = ref('GOOD LUCK!')
  const messageType = ref('idle')
  const totalWon   = ref(0)
  const stats      = reactive({ spins: 0, wins: 0, biggestWin: 0 })
  const lastWinLine = ref(-1)

  function setBet(v) {
    if (spinning.value) return
    bet.value = Math.max(10, Math.min(v, credits.value))
  }

  function spin(scene) {
    if (spinning.value) return
    if (credits.value < bet.value) {
      message.value    = 'INSUFFICIENT CREDITS'
      messageType.value = 'lose'
      return
    }

    credits.value -= bet.value
    spinning.value  = true
    stats.spins++
    message.value    = 'SPINNING…'
    messageType.value = 'idle'
    lastWinLine.value = -1

    scene.spin((grid) => {
      spinning.value = false

      const result = evaluate(grid)
      if (result) {
        const { win, lineIdx } = result
        const won = bet.value * win.multiplier
        credits.value += won
        totalWon.value += won
        stats.wins++
        if (won > stats.biggestWin) stats.biggestWin = won

        message.value     = `${win.label}  +${won}`
        messageType.value  = win.tier >= 3 ? 'jackpot' : 'win'
        lastWinLine.value  = lineIdx
        scene.triggerWin(win.tier, lineIdx)
      } else {
        message.value     = 'NO WIN — TRY AGAIN'
        messageType.value  = 'lose'
      }

      if (credits.value < 10) {
        credits.value = 1000
        message.value = 'RELOADED — 1000 CREDITS'
        messageType.value = 'idle'
      }
    })
  }

  return {
    credits, bet, spinning, message, messageType,
    totalWon, stats, lastWinLine,
    setBet, spin,
    SYMBOLS, PAYLINES,
  }
}
