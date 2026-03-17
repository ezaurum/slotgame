import * as THREE from 'three'

// ── Symbols ───────────────────────────────────────────────────────────────────
export const SYMBOLS = [
  { id: 0, label: '7',   emoji: false, color: '#FF2D55', bg: '#1A000A', glow: '#FF2D55' },
  { id: 1, label: '🍒',  emoji: true,  color: '#FF6B6B', bg: '#1A0005', glow: '#FF4040' },
  { id: 2, label: '🔔',  emoji: true,  color: '#FFD700', bg: '#1A1000', glow: '#FFD700' },
  { id: 3, label: '💎',  emoji: true,  color: '#00D4FF', bg: '#001418', glow: '#00D4FF' },
  { id: 4, label: 'BAR', emoji: false, color: '#FFFFFF', bg: '#080808', glow: '#CCCCCC' },
  { id: 5, label: '🍋',  emoji: true,  color: '#FFFF44', bg: '#141400', glow: '#FFFF00' },
  { id: 6, label: '⭐',  emoji: true,  color: '#FFD700', bg: '#14100A', glow: '#FFD700' },
]

// Paylines for 5 reels × 3 rows (row 0=top, 1=mid, 2=bot)
export const PAYLINES = [
  { rows: [1, 1, 1, 1, 1], label: '─ MIDDLE',   color: '#FFD700' },
  { rows: [0, 0, 0, 0, 0], label: '─ TOP',       color: '#FF2D55' },
  { rows: [2, 2, 2, 2, 2], label: '─ BOTTOM',    color: '#00D4FF' },
  { rows: [0, 1, 2, 1, 0], label: 'V MOUNTAIN',  color: '#39FF14' },
  { rows: [2, 1, 0, 1, 2], label: '∧ VALLEY',    color: '#FF8C00' },
]

const TEX_SIZE = 256
let _symTextures = null

function makeSymbolTexture(sym) {
  const c = document.createElement('canvas')
  c.width = TEX_SIZE; c.height = TEX_SIZE
  const ctx = c.getContext('2d')

  ctx.fillStyle = sym.bg
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE)

  // Glow border
  ctx.strokeStyle = sym.glow
  ctx.lineWidth = 6
  ctx.shadowColor = sym.glow
  ctx.shadowBlur = 22
  ctx.strokeRect(5, 5, TEX_SIZE - 10, TEX_SIZE - 10)

  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 1
  ctx.shadowBlur = 0
  ctx.strokeRect(12, 12, TEX_SIZE - 24, TEX_SIZE - 24)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = sym.glow
  ctx.shadowBlur = 32
  ctx.fillStyle = sym.color

  if (sym.emoji) {
    ctx.font = `114px serif`
    ctx.fillText(sym.label, TEX_SIZE / 2, TEX_SIZE / 2 + 5)
  } else if (sym.label === 'BAR') {
    ctx.shadowBlur = 18
    ctx.font = `bold 68px "Bebas Neue", sans-serif`
    ctx.fillText(sym.label, TEX_SIZE / 2, TEX_SIZE / 2)
  } else {
    ctx.font = `bold 148px "Bebas Neue", sans-serif`
    ctx.fillText(sym.label, TEX_SIZE / 2, TEX_SIZE / 2 + 6)
  }
  return new THREE.CanvasTexture(c)
}

export function getSymTextures() {
  if (!_symTextures) _symTextures = SYMBOLS.map(makeSymbolTexture)
  return _symTextures
}

// ── Layout constants ──────────────────────────────────────────────────────────
const REEL_COUNT  = 5
const REEL_X      = [-3.5, -1.75, 0, 1.75, 3.5]
const SLOT_H      = 1.54   // height per symbol cell
const SLOT_W      = 1.45   // width of each symbol cell
const PLANE_COUNT = 5      // 3 visible + 1 buffer above + 1 buffer below
const RECYCLE_Y   = -3 * SLOT_H          // plane exits below this → recycle to top
const CLIP_HALF   = 1.5 * SLOT_H + 0.07  // clip zone half-height (~2.38)

// Cylinder curve: quadratic warp in Z (stronger drum feel)
function drumZ(y) {
  return -y * y * 0.028
}

// ── ScrollReel ────────────────────────────────────────────────────────────────
// Distance-based absolute-position scroll. Textures only change in buffer zone.
class ScrollReel {
  constructor(scene, x, clipPlanes) {
    this.x = x
    this.scene = scene
    this.planes = []
    this.velocity = 0
    this.spinning = false
    this._distLeft = 0
    this._targetSym = 0
    this._landingSet = false
    this._onDone = null

    // Randomised symbol sequence
    this._seq = Array.from({ length: 200 }, () => Math.floor(Math.random() * SYMBOLS.length))
    this._seqPos = 0

    const textures = getSymTextures()
    const geo = new THREE.PlaneGeometry(SLOT_W, SLOT_H - 0.06)

    for (let i = 0; i < PLANE_COUNT; i++) {
      const y = (2 - i) * SLOT_H   // top-to-bottom: +2H, +H, 0, -H, -2H
      const symId = this._nextSym()
      const mat = new THREE.MeshStandardMaterial({
        map: textures[symId],
        metalness: 0.04,
        roughness: 0.55,
        clippingPlanes: clipPlanes,
        clipShadows: false,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(x, y, drumZ(y))
      scene.add(mesh)
      this.planes.push({ y, symId, mesh })
    }
  }

  _nextSym() {
    return this._seq[this._seqPos++ % this._seq.length]
  }

  // distance in world units to scroll; targetSym: SYMBOLS index for center on stop
  startSpin(distance, targetSym, onDone) {
    this._distLeft   = distance
    this._targetSym  = targetSym
    this._onDone     = onDone
    this._landingSet = false
    this.spinning    = true
    this.velocity    = 0.01
  }

  update() {
    if (!this.spinning) return

    // Velocity management
    const DECEL_DIST = 6.5 * SLOT_H
    const MAX_VEL    = 0.19
    if (this._distLeft > DECEL_DIST) {
      this.velocity = Math.min(MAX_VEL, this.velocity + 0.007)
    } else {
      this.velocity = Math.max(0.006, this.velocity * 0.906)
    }

    this._distLeft -= this.velocity

    // Move all planes DOWN
    for (const p of this.planes) {
      p.y -= this.velocity
    }

    // Recycle the bottommost plane when it exits below RECYCLE_Y
    const bot = this.planes.reduce((a, b) => a.y < b.y ? a : b)
    if (bot.y < RECYCLE_Y) {
      const top = this.planes.reduce((a, b) => a.y > b.y ? a : b)
      bot.y = top.y + SLOT_H  // teleport to just above topmost

      // Assign symbol – landing plane: the one that arrives at y≈0 when distLeft≈0
      // bot.y ≈ 3*SLOT_H; it needs to travel bot.y more units to reach 0.
      // We set it as landing when bot.y ≈ _distLeft
      const distToCenter = bot.y
      if (!this._landingSet && Math.abs(this._distLeft - distToCenter) < SLOT_H * 1.2) {
        bot.symId = this._targetSym
        this._landingSet = true
      } else {
        bot.symId = this._nextSym()
      }

      const textures = getSymTextures()
      bot.mesh.material.map = textures[bot.symId]
      bot.mesh.material.needsUpdate = true
    }

    // Update mesh positions
    for (const p of this.planes) {
      p.mesh.position.y = p.y
      p.mesh.position.z = drumZ(p.y)
    }

    // Stop: distance exhausted and slow enough
    if (this._distLeft <= 0 && this.velocity < 0.012) {
      this._snapToGrid()
      this.spinning = false
      this.velocity = 0
      if (this._onDone) this._onDone()
    }
  }

  _snapToGrid() {
    // Find the plane closest to y=0 and align all planes so it's exactly at 0
    const center = this.planes.reduce((a, b) =>
      Math.abs(a.y) < Math.abs(b.y) ? a : b)
    const shift = -center.y
    if (Math.abs(shift) < SLOT_H / 2) {
      for (const p of this.planes) {
        p.y += shift
        p.mesh.position.y = p.y
        p.mesh.position.z = drumZ(p.y)
      }
    }
  }

  // Return symbol id for row: 0=top(+SLOT_H), 1=mid(0), 2=bot(-SLOT_H)
  getRow(row) {
    const targetY = (1 - row) * SLOT_H
    const p = this.planes.reduce((a, b) =>
      Math.abs(a.y - targetY) < Math.abs(b.y - targetY) ? a : b)
    return p.symId
  }

  dispose() {
    this.planes.forEach(p => {
      this.scene.remove(p.mesh)
      p.mesh.geometry.dispose()
      p.mesh.material.dispose()
    })
  }
}

// ── SlotScene ─────────────────────────────────────────────────────────────────
export class SlotScene {
  constructor(canvas) {
    this.canvas   = canvas
    this.reels    = []
    this.spinning = false
    this._particles = []
    this._animId  = null
    this._clock   = new THREE.Clock()
    this._winLine = null
    this._paylineObjects = []

    this._init()
    this._animate()
  }

  _init() {
    const rect = this.canvas.getBoundingClientRect()
    const w = rect.width  || this.canvas.parentElement?.clientWidth  || 900
    const h = rect.height || this.canvas.parentElement?.clientHeight || 480

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)   // false = don't override CSS
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.4
    this.renderer.localClippingEnabled = true

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2(0x06060E, 0.045)

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.1, 80)
    this.camera.position.set(0, 0.2, 11)
    this.camera.lookAt(0, 0.2, 0)

    // ── Lighting (brighter) ────────────────────────────────────────────────
    this.scene.add(new THREE.AmbientLight(0x2A2A4F, 3.5))

    const key = new THREE.DirectionalLight(0xFFEEDD, 2.5)
    key.position.set(0, 6, 6)
    this.scene.add(key)

    this._reelLight = new THREE.PointLight(0xFFD700, 5, 14)
    this._reelLight.position.set(0, 3, 4)
    this.scene.add(this._reelLight)

    const lBlue = new THREE.PointLight(0x00AAFF, 3.5, 16)
    lBlue.position.set(-7, 0, 5)
    this.scene.add(lBlue)

    const lRed = new THREE.PointLight(0xFF3355, 3.5, 16)
    lRed.position.set(7, 0, 5)
    this.scene.add(lRed)

    const lGreen = new THREE.PointLight(0x00FF88, 1.5, 12)
    lGreen.position.set(0, -4, 4)
    this.scene.add(lGreen)

    // ── Clipping planes ───────────────────────────────────────────────────
    this._clipPlanes = [
      new THREE.Plane(new THREE.Vector3(0, -1, 0), CLIP_HALF),
      new THREE.Plane(new THREE.Vector3(0,  1, 0), CLIP_HALF),
    ]

    // ── Machine body ──────────────────────────────────────────────────────
    this._buildBody()

    // ── Reels ─────────────────────────────────────────────────────────────
    for (const x of REEL_X) {
      this.reels.push(new ScrollReel(this.scene, x, this._clipPlanes))
    }

    // ── Payline indicators ────────────────────────────────────────────────
    this._buildPaylineIndicators()

    // ── Win line (horizontal center) ──────────────────────────────────────
    this._buildWinLine()

    // ── Resize ────────────────────────────────────────────────────────────
    this._onResize = () => {
      const r = this.canvas.getBoundingClientRect()
      const cw = r.width  || 900
      const ch = r.height || 480
      this.camera.aspect = cw / ch
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(cw, ch, false)
    }
    window.addEventListener('resize', this._onResize)
  }

  _buildBody() {
    const goldMat = () => new THREE.MeshStandardMaterial({
      color: 0xFFD700, metalness: 0.9, roughness: 0.1,
      emissive: 0xAA7700, emissiveIntensity: 0.25,
    })
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x0D0B1C, metalness: 0.55, roughness: 0.4,
    })
    const deepMat = new THREE.MeshStandardMaterial({
      color: 0x040310, metalness: 0.2, roughness: 0.9,
    })

    // Cabinet
    const cab = new THREE.Mesh(new THREE.BoxGeometry(11.2, 8.4, 0.9), darkMat)
    cab.position.set(0, 0.2, -1.3)
    this.scene.add(cab)

    const bay = new THREE.Mesh(new THREE.BoxGeometry(9.8, 5.2, 0.5), deepMat)
    bay.position.set(0, 0.2, -0.6)
    this.scene.add(bay)

    // Gold trim
    const add = (geo, x, y, z) => {
      const m = new THREE.Mesh(geo, goldMat())
      m.position.set(x, y, z)
      this.scene.add(m)
    }
    add(new THREE.BoxGeometry(11.2, 0.28, 1.1), 0,  4.4, -0.85)
    add(new THREE.BoxGeometry(11.2, 0.28, 1.1), 0, -4.0, -0.85)
    add(new THREE.BoxGeometry(0.28, 8.68, 1.1), -5.76, 0.2, -0.85)
    add(new THREE.BoxGeometry(0.28, 8.68, 1.1),  5.76, 0.2, -0.85)

    // Reel window frame
    const hw = REEL_X[REEL_COUNT - 1] + SLOT_W / 2 + 0.15  // half-width of window
    add(new THREE.BoxGeometry(hw * 2 + 0.2, 0.14, 0.55), 0,  CLIP_HALF + 0.32, -0.35)
    add(new THREE.BoxGeometry(hw * 2 + 0.2, 0.14, 0.55), 0, -CLIP_HALF - 0.12, -0.35)
    add(new THREE.BoxGeometry(0.14, CLIP_HALF * 2 + 0.46, 0.55), -hw, 0.2, -0.35)
    add(new THREE.BoxGeometry(0.14, CLIP_HALF * 2 + 0.46, 0.55),  hw, 0.2, -0.35)

    // Reel dividers
    for (let i = 0; i < REEL_COUNT - 1; i++) {
      const dx = (REEL_X[i] + REEL_X[i + 1]) / 2
      const dv = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, CLIP_HALF * 2 + 0.08, 0.4),
        goldMat()
      )
      dv.position.set(dx, 0.2, -0.12)
      this.scene.add(dv)
    }

    // Neon LED strips
    const neon = (col) => new THREE.MeshStandardMaterial({
      color: col, emissive: col, emissiveIntensity: 5,
    })
    const ledGeo = new THREE.BoxGeometry(hw * 2 + 0.3, 0.055, 0.055)
    const lt = new THREE.Mesh(ledGeo, neon(0xFF2D55))
    lt.position.set(0, CLIP_HALF + 0.4, 0.22)
    this.scene.add(lt)
    const lb = new THREE.Mesh(ledGeo, neon(0xFF2D55))
    lb.position.set(0, -CLIP_HALF - 0.2, 0.22)
    this.scene.add(lb)

    // Side neon strips
    const sideGeo = new THREE.BoxGeometry(0.055, CLIP_HALF * 2 + 0.5, 0.055)
    const sl = new THREE.Mesh(sideGeo, neon(0x00D4FF))
    sl.position.set(-hw - 0.02, 0.2, 0.22)
    this.scene.add(sl)
    const sr = new THREE.Mesh(sideGeo, neon(0x00D4FF))
    sr.position.set(hw + 0.02, 0.2, 0.22)
    this.scene.add(sr)

    // Coin tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(5, 0.55, 0.9), darkMat)
    tray.position.set(0, -3.4, 0.4)
    this.scene.add(tray)
  }

  _buildPaylineIndicators() {
    // Thin translucent lines along each payline path (visible in side panels)
    // We'll draw them dynamically during win; for now just store the data
    this._paylineObjects = PAYLINES.map(() => null)
  }

  _buildWinLine() {
    const geo = new THREE.PlaneGeometry((REEL_X[REEL_COUNT-1] + SLOT_W/2) * 2 + 0.15, 0.028)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xFFD700, emissive: 0xFFD700, emissiveIntensity: 3.5,
      transparent: true, opacity: 0.65,
    })
    this._winLine = new THREE.Mesh(geo, mat)
    this._winLine.position.set(0, 0.2, 0.92)
    this.scene.add(this._winLine)
  }

  // Flash a payline visually for a moment
  flashPayline(lineIdx, durationMs = 1200) {
    this._clearPaylineFlashes()
    const line = PAYLINES[lineIdx]
    if (!line) return

    const col = new THREE.Color(line.color)
    const mat = new THREE.MeshStandardMaterial({
      color: col, emissive: col, emissiveIntensity: 6,
      transparent: true, opacity: 0.75,
    })

    // Build a thin strip connecting the row positions across all reels
    const points = REEL_X.map((rx, ri) => {
      const row = line.rows[ri]
      const ry = (1 - row) * SLOT_H + 0.2
      return new THREE.Vector3(rx, ry, 0.95)
    })

    // Draw as a line of thin quads between each reel pair
    const group = new THREE.Group()
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1]
      const len = a.distanceTo(b)
      const mid = a.clone().lerp(b, 0.5)
      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.055), mat)
      seg.position.copy(mid)
      seg.rotation.z = angle
      group.add(seg)
    }
    this.scene.add(group)
    this._paylineFlashGroup = group

    // Also flash dots at each winning position
    points.forEach(pt => {
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(0.12, 16),
        new THREE.MeshStandardMaterial({
          color: col, emissive: col, emissiveIntensity: 8,
          transparent: true, opacity: 0.9,
        })
      )
      dot.position.copy(pt)
      group.add(dot)
    })

    setTimeout(() => this._clearPaylineFlashes(), durationMs)
  }

  _clearPaylineFlashes() {
    if (this._paylineFlashGroup) {
      this.scene.remove(this._paylineFlashGroup)
      this._paylineFlashGroup = null
    }
  }

  spin(onResult) {
    if (this.spinning) return
    this.spinning = true

    const results = Array.from({ length: REEL_COUNT }, () =>
      Math.floor(Math.random() * SYMBOLS.length))

    let done = 0
    this.reels.forEach((reel, i) => {
      const dist = (22 + i * 6 + Math.floor(Math.random() * 8)) * SLOT_H
      reel.startSpin(dist, results[i], () => {
        done++
        if (done === REEL_COUNT) {
          this.spinning = false
          if (onResult) {
            // Build 5×3 grid: grid[reelIdx][row]
            const grid = this.reels.map(r => [r.getRow(0), r.getRow(1), r.getRow(2)])
            onResult(grid)
          }
        }
      })
    })
  }

  triggerWin(tier, lineIdx) {
    const colors = [0xFFD700, 0xFF2D55, 0x00D4FF]
    const counts = [60, 110, 200]
    this._spawnParticles(counts[Math.min(tier - 1, 2)], colors[Math.min(tier - 1, 2)])

    if (this._winLine) {
      this._winLine.material.emissiveIntensity = 12
      this._winLine.material.opacity = 1
      setTimeout(() => {
        if (this._winLine) {
          this._winLine.material.emissiveIntensity = 3.5
          this._winLine.material.opacity = 0.65
        }
      }, 500)
    }

    if (lineIdx !== undefined) this.flashPayline(lineIdx)
  }

  _spawnParticles(count, color) {
    const hw = REEL_X[REEL_COUNT - 1] + SLOT_W
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const vel = []

    for (let i = 0; i < count; i++) {
      pos[i*3]   = (Math.random() - 0.5) * hw * 2.2
      pos[i*3+1] = (Math.random() - 0.5) * CLIP_HALF * 2 + 0.2
      pos[i*3+2] = 0.95
      vel.push({
        x: (Math.random() - 0.5) * 0.07,
        y: Math.random() * 0.06 + 0.01,
        life: 1.0,
        decay: 0.004 + Math.random() * 0.007,
        size: 0.1 + Math.random() * 0.18,
      })
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.PointsMaterial({
      color, size: 0.16, sizeAttenuation: true,
      transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
    const pts = new THREE.Points(geo, mat)
    this.scene.add(pts)
    this._particles.push({ pts, vel, pos })
  }

  _updateParticles() {
    for (let p = this._particles.length - 1; p >= 0; p--) {
      const { pts, vel, pos } = this._particles[p]
      let alive = false
      for (let i = 0; i < vel.length; i++) {
        vel[i].life -= vel[i].decay
        if (vel[i].life > 0) {
          alive = true
          pos[i*3]   += vel[i].x
          pos[i*3+1] += vel[i].y
          // Gravity
          vel[i].y   -= 0.0008
        }
      }
      pts.geometry.attributes.position.needsUpdate = true
      pts.material.opacity = vel.reduce((a, v) => a + Math.max(0, v.life), 0) / vel.length

      if (!alive) {
        this.scene.remove(pts)
        pts.geometry.dispose()
        pts.material.dispose()
        this._particles.splice(p, 1)
      }
    }
  }

  _animate() {
    this._animId = requestAnimationFrame(() => this._animate())
    const t = this._clock.getElapsedTime()

    // Pulsing warm light
    if (this._reelLight) {
      this._reelLight.intensity = 4.5 + Math.sin(t * 2.1) * 0.8
    }

    this.reels.forEach(r => r.update())
    this._updateParticles()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this._animId)
    window.removeEventListener('resize', this._onResize)
    this.reels.forEach(r => r.dispose())
    this.renderer.dispose()
    if (_symTextures) {
      _symTextures.forEach(t => t.dispose())
      _symTextures = null
    }
  }
}
