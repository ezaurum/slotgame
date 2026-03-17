import * as THREE from 'three'

export const SYMBOLS = [
  { id: 0, label: '7',   emoji: false, color: '#FF2D55', bg: '#200010', glow: '#FF2D55' },
  { id: 1, label: '🍒',  emoji: true,  color: '#FF6B6B', bg: '#200008', glow: '#FF4040' },
  { id: 2, label: '🔔',  emoji: true,  color: '#FFD700', bg: '#201400', glow: '#FFD700' },
  { id: 3, label: '💎',  emoji: true,  color: '#00D4FF', bg: '#001A20', glow: '#00D4FF' },
  { id: 4, label: 'BAR', emoji: false, color: '#FFFFFF', bg: '#0A0A0A', glow: '#AAAAAA' },
  { id: 5, label: '🍋',  emoji: true,  color: '#FFFF44', bg: '#1A1A00', glow: '#FFFF00' },
]

const TEX_SIZE = 256

function makeSymbolTexture(sym) {
  const c = document.createElement('canvas')
  c.width = TEX_SIZE
  c.height = TEX_SIZE
  const ctx = c.getContext('2d')

  // BG
  ctx.fillStyle = sym.bg
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE)

  // Outer glow border
  ctx.strokeStyle = sym.glow
  ctx.lineWidth = 7
  ctx.shadowColor = sym.glow
  ctx.shadowBlur = 18
  ctx.strokeRect(5, 5, TEX_SIZE - 10, TEX_SIZE - 10)

  // Inner subtle border
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 1.5
  ctx.shadowBlur = 0
  ctx.strokeRect(13, 13, TEX_SIZE - 26, TEX_SIZE - 26)

  // Symbol
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = sym.glow
  ctx.shadowBlur = 28
  ctx.fillStyle = sym.color

  if (sym.emoji) {
    ctx.font = `112px serif`
    ctx.fillText(sym.label, TEX_SIZE / 2, TEX_SIZE / 2 + 4)
  } else if (sym.label === 'BAR') {
    ctx.font = `bold 70px "Bebas Neue", sans-serif`
    ctx.fillText(sym.label, TEX_SIZE / 2, TEX_SIZE / 2)
  } else {
    // "7"
    ctx.font = `bold 140px "Bebas Neue", monospace`
    ctx.fillText(sym.label, TEX_SIZE / 2, TEX_SIZE / 2 + 4)
  }

  return new THREE.CanvasTexture(c)
}

// Pre-build all symbol textures (shared)
let _symTextures = null
function getSymTextures() {
  if (!_symTextures) _symTextures = SYMBOLS.map(makeSymbolTexture)
  return _symTextures
}

// ─────────────────────────────────────────
// ScrollReel: 5 planes stacked, scroll down
// ─────────────────────────────────────────
const SLOT_H = 1.58   // height of one symbol slot
const SLOT_W = 1.72   // width of one symbol slot
const VISIBLE_SLOTS = 3
const PLANE_COUNT = 5  // one above + 3 visible + one below

// Drum curve: subtle Z offset per Y slot position (simulates cylinder curve)
function drumZ(yPos) {
  return -Math.abs(yPos) * 0.045
}

class ScrollReel {
  constructor(scene, x, clippingPlanes) {
    this.x = x
    this.scene = scene
    this.planes = []
    this.symOrder = []   // which SYMBOLS index each plane shows
    this.scrollY = 0     // fractional scroll offset (0..SLOT_H)
    this.spinning = false
    this.velocity = 0
    this.targetTicks = 0 // remaining whole slots to scroll
    this.onDone = null
    this.resultSymIdx = 0

    const textures = getSymTextures()

    // Build random symbol sequence for this reel
    this._sequence = []
    for (let k = 0; k < 60; k++) {
      this._sequence.push(Math.floor(Math.random() * SYMBOLS.length))
    }
    this._seqPos = 0

    // Create planes
    const geo = new THREE.PlaneGeometry(SLOT_W, SLOT_H - 0.05)
    for (let i = 0; i < PLANE_COUNT; i++) {
      const symId = this._nextSym()
      this.symOrder.push(symId)

      const mat = new THREE.MeshStandardMaterial({
        map: textures[symId].clone(),
        metalness: 0.05,
        roughness: 0.6,
        clippingPlanes,
      })
      mat.map.needsUpdate = true

      const mesh = new THREE.Mesh(geo, mat)
      const yPos = (i - 2) * SLOT_H  // centered on slot 2 (middle)
      mesh.position.set(x, yPos, drumZ(yPos))
      scene.add(mesh)
      this.planes.push(mesh)
    }
  }

  _nextSym() {
    const v = this._sequence[this._seqPos % this._sequence.length]
    this._seqPos++
    return v
  }

  _updatePlaneTextures() {
    const textures = getSymTextures()
    for (let i = 0; i < PLANE_COUNT; i++) {
      const symId = this.symOrder[i]
      this.planes[i].material.map = textures[symId]
      this.planes[i].material.needsUpdate = true
    }
  }

  /**
   * Start spinning.
   * @param {number} extraTicks - full slots to scroll (determines speed/duration)
   * @param {number} targetSymId - the SYMBOLS index to land on
   * @param {function} onDone
   */
  startSpin(extraTicks, targetSymId, onDone) {
    this.spinning = true
    this.targetTicks = extraTicks
    this.velocity = 0.12
    this.onDone = onDone
    this.resultSymIdx = targetSymId
    // Pre-load the landing symbol into position
    // The plane that will be at center (index 2) when we stop
    // will be set just before stopping
    this._landingSet = false
  }

  update(delta) {
    if (!this.spinning) return

    // Advance scroll
    this.scrollY += this.velocity

    // Decelerate as we approach target
    if (this.targetTicks <= 3) {
      this.velocity = Math.max(0.018, this.velocity * 0.94)
    } else {
      this.velocity = Math.min(0.22, this.velocity + 0.008)
    }

    // Recycle planes when we scroll a full slot height
    while (this.scrollY >= SLOT_H) {
      this.scrollY -= SLOT_H
      this.targetTicks--

      // Move the topmost plane to the bottom
      const topPlane = this.planes.shift()
      this.symOrder.shift()

      // Bottom plane's Y = last plane's Y - SLOT_H
      const bottomY = this.planes[this.planes.length - 1].position.y - SLOT_H
      topPlane.position.set(this.x, bottomY, drumZ(bottomY))

      // Assign new symbol to recycled plane
      let newSym
      if (this.targetTicks === 1 && !this._landingSet) {
        // Land on the target symbol at the window center
        // When targetTicks hits 0, plane index 2 = center
        // We're setting the plane that will arrive at center
        newSym = this.resultSymIdx
        this._landingSet = true
      } else {
        newSym = this._nextSym()
      }
      this.symOrder.push(newSym)

      const textures = getSymTextures()
      topPlane.material.map = textures[newSym]
      topPlane.material.needsUpdate = true

      this.planes.push(topPlane)

      if (this.targetTicks <= 0) {
        // Snap to integer position
        this.scrollY = 0
        this.spinning = false
        this.velocity = 0
        this._updatePlanes()
        if (this.onDone) this.onDone()
        return
      }
    }

    this._updatePlanes()
  }

  _updatePlanes() {
    for (let i = 0; i < PLANE_COUNT; i++) {
      const baseY = (i - 2) * SLOT_H + this.scrollY
      this.planes[i].position.y = baseY
      this.planes[i].position.z = drumZ(baseY)
    }
  }

  getWindowSymbols() {
    // Returns [top, mid, bottom] symbol ids currently in the 3 visible slots
    return [this.symOrder[1], this.symOrder[2], this.symOrder[3]]
  }

  dispose() {
    this.planes.forEach(p => {
      this.scene.remove(p)
      p.geometry.dispose()
      p.material.dispose()
    })
  }
}

// ─────────────────────────────────────────
// Main scene
// ─────────────────────────────────────────
const REEL_X = [-2.55, 0, 2.55]

export class SlotScene {
  constructor(canvas) {
    this.canvas = canvas
    this.scrollReels = []
    this.spinning = false
    this._particles = []
    this._animId = null
    this._clock = new THREE.Clock()
    this._winLine = null

    this._init()
    this._animate()
  }

  _init() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.1
    this.renderer.localClippingEnabled = true

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.FogExp2(0x08080F, 0.06)

    this.camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 80)
    this.camera.position.set(0, 0.2, 8.5)
    this.camera.lookAt(0, 0.2, 0)

    // Lights
    this.scene.add(new THREE.AmbientLight(0x1A1A2F, 2.5))

    const keyLight = new THREE.DirectionalLight(0xFFEECC, 1.5)
    keyLight.position.set(2, 5, 5)
    this.scene.add(keyLight)

    this._reelLight = new THREE.PointLight(0xFFD700, 2.5, 12)
    this._reelLight.position.set(0, 2, 3)
    this.scene.add(this._reelLight)

    const blueL = new THREE.PointLight(0x00AAFF, 1.8, 14)
    blueL.position.set(-6, 1, 4)
    this.scene.add(blueL)

    const redL = new THREE.PointLight(0xFF2244, 1.8, 14)
    redL.position.set(6, 1, 4)
    this.scene.add(redL)

    // Clipping planes for reel window
    const halfH = (VISIBLE_SLOTS / 2) * SLOT_H   // 2.37
    const clipTop    = new THREE.Plane(new THREE.Vector3(0, -1, 0),  halfH + 0.08)
    const clipBottom = new THREE.Plane(new THREE.Vector3(0,  1, 0),  halfH + 0.08)
    this._clipPlanes = [clipTop, clipBottom]

    // Build machine body
    this._buildBody()

    // Build scroll reels
    for (const x of REEL_X) {
      this.scrollReels.push(new ScrollReel(this.scene, x, this._clipPlanes))
    }

    // Win line
    this._buildWinLine()

    // Resize
    this._onResize = () => {
      const cw = this.canvas.clientWidth
      const ch = this.canvas.clientHeight
      this.camera.aspect = cw / ch
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(cw, ch)
    }
    window.addEventListener('resize', this._onResize)
  }

  _buildBody() {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xFFD700, metalness: 0.85, roughness: 0.15,
      emissive: 0xAA8800, emissiveIntensity: 0.2,
    })
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x0E0B1E, metalness: 0.5, roughness: 0.4,
    })
    const deepMat = new THREE.MeshStandardMaterial({
      color: 0x050410, metalness: 0.2, roughness: 0.9,
    })

    // Cabinet back
    const cab = new THREE.Mesh(new THREE.BoxGeometry(10.4, 8.2, 0.8), darkMat)
    cab.position.set(0, 0.2, -1.2)
    this.scene.add(cab)

    // Reel bay
    const bay = new THREE.Mesh(new THREE.BoxGeometry(9.0, 5.0, 0.4), deepMat)
    bay.position.set(0, 0.2, -0.55)
    this.scene.add(bay)

    // Gold border frame
    const makeFrame = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), goldMat)
      m.position.set(x, y, z)
      this.scene.add(m)
    }
    // Top / bottom
    makeFrame(10.4, 0.28, 1.0, 0,  4.34, -0.8)
    makeFrame(10.4, 0.28, 1.0, 0, -3.94, -0.8)
    // Left / right
    makeFrame(0.28, 8.6, 1.0, -5.34, 0.2, -0.8)
    makeFrame(0.28, 8.6, 1.0,  5.34, 0.2, -0.8)

    // Reel window frame (inner gold rim)
    const halfH = (VISIBLE_SLOTS / 2) * SLOT_H
    const halfW = 4.4
    makeFrame(halfW * 2 + 0.2, 0.14, 0.5, 0,  halfH + 0.28, -0.3)
    makeFrame(halfW * 2 + 0.2, 0.14, 0.5, 0, -halfH - 0.08, -0.3)
    makeFrame(0.14, halfH * 2 + 0.42, 0.5, -halfW, 0.2, -0.3)
    makeFrame(0.14, halfH * 2 + 0.42, 0.5,  halfW, 0.2, -0.3)

    // Reel dividers
    const divMat = new THREE.MeshStandardMaterial({
      color: 0xFFD700, metalness: 0.9, roughness: 0.1,
    })
    for (const dx of [-1.28, 1.28]) {
      const div = new THREE.Mesh(new THREE.BoxGeometry(0.12, halfH * 2 + 0.15, 0.4), divMat)
      div.position.set(dx, 0.2, -0.1)
      this.scene.add(div)
    }

    // Neon LED strips
    const neonMat = (color) => new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 4,
    })
    const ledGeo = new THREE.BoxGeometry(9.0, 0.06, 0.06)
    const ledTop = new THREE.Mesh(ledGeo, neonMat(0xFF2D55))
    ledTop.position.set(0, halfH + 0.35, 0.2)
    this.scene.add(ledTop)
    const ledBot = new THREE.Mesh(ledGeo, neonMat(0xFF2D55))
    ledBot.position.set(0, -halfH - 0.15, 0.2)
    this.scene.add(ledBot)

    // Coin tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.55, 0.9), darkMat)
    tray.position.set(0, -3.4, 0.35)
    this.scene.add(tray)
    const trayInner = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.4, 0.5), deepMat)
    trayInner.position.set(0, -3.3, 0.55)
    this.scene.add(trayInner)
  }

  _buildWinLine() {
    const geo = new THREE.PlaneGeometry(8.8, 0.03)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xFFD700,
      emissive: 0xFFD700,
      emissiveIntensity: 3,
      transparent: true,
      opacity: 0.6,
    })
    this._winLine = new THREE.Mesh(geo, mat)
    this._winLine.position.set(0, 0.2, 0.85)
    this.scene.add(this._winLine)
  }

  spin(onResult) {
    if (this.spinning) return
    this.spinning = true

    const results = []
    let doneCount = 0
    const total = this.scrollReels.length

    this.scrollReels.forEach((reel, i) => {
      const targetSymId = Math.floor(Math.random() * SYMBOLS.length)
      results.push(targetSymId)

      const extraTicks = 20 + i * 8 + Math.floor(Math.random() * 10)

      reel.startSpin(extraTicks, targetSymId, () => {
        doneCount++
        if (doneCount === total) {
          this.spinning = false
          if (onResult) onResult(results)
        }
      })
    })
  }

  triggerWin(tier) {
    const colors   = [0xFFD700, 0xFF2D55, 0x00D4FF]
    const counts   = [50,       90,       160      ]
    const color  = colors[Math.min(tier - 1, 2)]
    const count  = counts[Math.min(tier - 1, 2)]

    this._spawnParticles(count, color)

    if (this._winLine) {
      this._winLine.material.emissiveIntensity = 10
      this._winLine.material.opacity = 1
      setTimeout(() => {
        if (this._winLine) {
          this._winLine.material.emissiveIntensity = 3
          this._winLine.material.opacity = 0.6
        }
      }, 500)
    }
  }

  _spawnParticles(count, color) {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const vel = []

    for (let i = 0; i < count; i++) {
      pos[i*3]   = (Math.random() - 0.5) * 9
      pos[i*3+1] = (Math.random() - 0.5) * 4.5 + 0.2
      pos[i*3+2] = 0.9
      vel.push({
        x: (Math.random() - 0.5) * 0.06,
        y: Math.random() * 0.05 + 0.01,
        life: 1.0,
        decay: 0.006 + Math.random() * 0.008,
      })
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.PointsMaterial({
      color, size: 0.13,
      transparent: true, opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const pts = new THREE.Points(geo, mat)
    this.scene.add(pts)
    this._particles.push({ pts, vel, pos })
  }

  _updateParticles() {
    for (let p = this._particles.length - 1; p >= 0; p--) {
      const { pts, vel, pos } = this._particles[p]
      let anyAlive = false
      for (let i = 0; i < vel.length; i++) {
        vel[i].life -= vel[i].decay
        if (vel[i].life > 0) {
          anyAlive = true
          pos[i*3]   += vel[i].x
          pos[i*3+1] += vel[i].y
        }
      }
      pts.geometry.attributes.position.needsUpdate = true
      pts.material.opacity = vel.reduce((a,v) => a+Math.max(0,v.life), 0) / vel.length

      if (!anyAlive) {
        this.scene.remove(pts)
        pts.geometry.dispose()
        pts.material.dispose()
        this._particles.splice(p, 1)
      }
    }
  }

  _animate() {
    this._animId = requestAnimationFrame(() => this._animate())
    const delta = this._clock.getDelta()
    const t = this._clock.getElapsedTime()

    // Pulse top light
    if (this._reelLight) {
      this._reelLight.intensity = 2.2 + Math.sin(t * 1.8) * 0.4
    }

    // Win line subtle pulse
    if (this._winLine) {
      this._winLine.material.emissiveIntensity =
        Math.max(3, this._winLine.material.emissiveIntensity) *
        (this.spinning ? 1 : 1)
    }

    this.scrollReels.forEach(r => r.update(delta))
    this._updateParticles()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this._animId)
    window.removeEventListener('resize', this._onResize)
    this.scrollReels.forEach(r => r.dispose())
    this.renderer.dispose()
    if (_symTextures) {
      _symTextures.forEach(t => t.dispose())
      _symTextures = null
    }
  }
}
