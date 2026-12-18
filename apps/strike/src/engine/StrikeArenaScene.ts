import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { ArenaDie, DieFace } from '../composables/useGame'
import {
  clampTargetPoint,
  computeBallisticLaunch,
  DIE_HALF,
  DIE_SIZE,
  GRAVITY_Y,
  quaternionForFace,
  type QuatLike,
  type Vec3Like
} from './physicsWorld'
import { createArenaFeltTexture, createDieFaceTexture } from './diceTextures'

interface DieVisual {
  id: string
  group: THREE.Group
  shellMat: THREE.MeshPhysicalMaterial
  ringMesh: THREE.Mesh
  ringMat: THREE.MeshBasicMaterial
  targetPos: THREE.Vector3
  targetQuat: THREE.Quaternion
  face: DieFace
  isMatched: boolean
  isDestroyed: boolean
  isBumped: boolean
  bumpedUntil: number
  destroyProgress: number
}

interface ImpactWave {
  mesh: THREE.Mesh
  mat: THREE.MeshBasicMaterial
  age: number
  maxAge: number
  maxScale: number
}

export interface SceneCallbacks {
  onThrowGesture?: (targetX: number, targetZ: number, power: number) => void
  onAimChange?: (
    targetX: number,
    targetZ: number,
    power: number,
    lockedFace: DieFace | null,
    isDragging: boolean
  ) => void
  onContextLost?: () => void
}

export class StrikeArenaScene {
  private container: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private pmremTarget: THREE.WebGLRenderTarget
  private resizeObserver: ResizeObserver

  private feltMat: THREE.MeshStandardMaterial
  private feltTex: THREE.CanvasTexture
  private faceMaterials: THREE.MeshPhysicalMaterial[] = []
  private faceTextures: THREE.CanvasTexture[] = []
  private sharedBodyGeo: RoundedBoxGeometry
  private sharedDecalGeo: THREE.PlaneGeometry
  private sharedHighlightGeo: THREE.RingGeometry
  private sharedWaveGeo: THREE.RingGeometry

  private diceVisuals = new Map<string, DieVisual>()
  private impactWaves: ImpactWave[] = []

  // Interactive aim & trajectory overlay (pure WebGL)
  private aimGroup: THREE.Group
  private aimGhostDie: THREE.Mesh
  private aimReticle: THREE.Mesh
  private aimCenterDot: THREE.Mesh
  private aimLockRing: THREE.Mesh
  private aimArcPoints: THREE.Mesh[] = []
  private canAim = false
  private isAllInMode = false
  private isDraggingAim = false
  private targetX = 0
  private targetZ = 0
  private aimPower = 0.68
  private lockedDieFace: DieFace | null = null
  private lastTapTime = 0
  private lastTapClient = { x: 0, y: 0 }
  private raycaster = new THREE.Raycaster()
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

  private isSimulationDriving = false
  private bowlShake = 0
  private bowlGroup: THREE.Group
  private isDark = false

  private rafId: number | null = null
  private afterDrawTimer: number | null = null
  private disposed = false
  private isSoftwareGl = false
  private lastTickTime = performance.now()
  private callbacks: SceneCallbacks

  constructor(container: HTMLElement, isDark: boolean, callbacks: SceneCallbacks = {}) {
    this.container = container
    this.isDark = isDark
    this.callbacks = callbacks

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = isDark ? 1.12 : 1.06

    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)
    this.renderer.setSize(width, height)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    // Detect software GL fallback (SwiftShader / llvmpipe) to pace frames cleanly
    try {
      const gl = this.renderer.getContext()
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
      if (debugInfo) {
        const rendererStr = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
        this.isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr)
      }
    } catch (_e) {
      this.isSoftwareGl = false
    }

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(39, width / height, 0.1, 60)
    this.camera.position.set(0, 8.9, 6.2)
    this.camera.lookAt(0, 0.15, 0)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const envScene = new RoomEnvironment()
    this.pmremTarget = pmrem.fromScene(envScene, 0.04)
    this.scene.environment = this.pmremTarget.texture
    this.scene.environmentIntensity = isDark ? 0.85 : 0.72
    envScene.dispose()
    pmrem.dispose()

    // Studio Lighting
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x0b1220, isDark ? 0.65 : 0.82)
    this.scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.3)
    keyLight.position.set(4.5, 11.5, 5.2)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    keyLight.shadow.camera.near = 2
    keyLight.shadow.camera.far = 26
    const d = 4.6
    keyLight.shadow.camera.left = -d
    keyLight.shadow.camera.right = d
    keyLight.shadow.camera.top = d
    keyLight.shadow.camera.bottom = -d
    keyLight.shadow.bias = -0.0005
    this.scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85)
    rimLight.position.set(-6, 5, -5)
    this.scene.add(rimLight)

    const warmBounce = new THREE.PointLight(0xff6b57, 0.9, 14)
    warmBounce.position.set(4.2, 2.4, -3.6)
    this.scene.add(warmBounce)

    // Shared geometries & die textures
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    const faceOrder: DieFace[] = [5, 2, 'X', 6, 4, 3] // +X, -X, +Y, -Y, +Z, -Z
    for (const face of faceOrder) {
      const tex = createDieFaceTexture(face, maxAniso)
      this.faceTextures.push(tex)
      this.faceMaterials.push(
        new THREE.MeshPhysicalMaterial({
          map: tex,
          roughness: 0.22,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12
        })
      )
    }

    this.sharedBodyGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 4, 0.11)
    this.sharedDecalGeo = new THREE.PlaneGeometry(DIE_SIZE * 0.76, DIE_SIZE * 0.76)
    this.sharedHighlightGeo = new THREE.RingGeometry(0.46, 0.62, 32)
    this.sharedWaveGeo = new THREE.RingGeometry(0.28, 0.42, 36)

    // Build Arena Bowl
    this.bowlGroup = new THREE.Group()
    this.scene.add(this.bowlGroup)

    this.feltTex = createArenaFeltTexture(isDark, maxAniso)
    this.feltMat = new THREE.MeshStandardMaterial({
      map: this.feltTex,
      roughness: 0.88,
      metalness: 0.04
    })

    const feltFloor = new THREE.Mesh(new THREE.CircleGeometry(3.22, 64), this.feltMat)
    feltFloor.rotation.x = -Math.PI / 2
    feltFloor.receiveShadow = true
    this.bowlGroup.add(feltFloor)

    // Sculpted Stadium Bowl Lathe Profile
    const lathePoints = [
      new THREE.Vector2(3.16, 0.0),
      new THREE.Vector2(3.38, 0.24),
      new THREE.Vector2(3.56, 0.88),
      new THREE.Vector2(3.74, 1.05),
      new THREE.Vector2(3.98, 1.04),
      new THREE.Vector2(4.06, 0.65),
      new THREE.Vector2(3.98, -0.32),
      new THREE.Vector2(3.22, -0.45),
      new THREE.Vector2(0.0, -0.45)
    ]
    const bowlWallMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1a2232 : 0x222c3e,
      roughness: 0.36,
      metalness: 0.38
    })
    const bowlWall = new THREE.Mesh(new THREE.LatheGeometry(lathePoints, 64), bowlWallMat)
    bowlWall.receiveShadow = true
    bowlWall.castShadow = true
    this.bowlGroup.add(bowlWall)

    // Brushed outer metallic bezel ring
    const bezelMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x334155 : 0x475569,
      roughness: 0.28,
      metalness: 0.75
    })
    const bezelRing = new THREE.Mesh(new THREE.TorusGeometry(3.84, 0.065, 16, 72), bezelMat)
    bezelRing.rotation.x = Math.PI / 2
    bezelRing.position.y = 1.05
    this.bowlGroup.add(bezelRing)

    // Signature Joy-Con Blue & Coral stadium side rim arcs
    const blueArc = new THREE.Mesh(
      new THREE.TorusGeometry(3.85, 0.055, 12, 36, Math.PI * 0.75),
      new THREE.MeshStandardMaterial({
        color: 0x0095e8,
        emissive: 0x005599,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.4
      })
    )
    blueArc.rotation.x = Math.PI / 2
    blueArc.rotation.z = Math.PI * 0.625
    blueArc.position.y = 1.06
    this.bowlGroup.add(blueArc)

    const coralArc = new THREE.Mesh(
      new THREE.TorusGeometry(3.85, 0.055, 12, 36, Math.PI * 0.75),
      new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0x991b1b,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.4
      })
    )
    coralArc.rotation.x = Math.PI / 2
    coralArc.rotation.z = -Math.PI * 0.375
    coralArc.position.y = 1.06
    this.bowlGroup.add(coralArc)

    // Aim & Trajectory Guide Group
    this.aimGroup = new THREE.Group()
    this.aimGroup.visible = false
    this.scene.add(this.aimGroup)

    this.aimGhostDie = new THREE.Mesh(
      new RoundedBoxGeometry(DIE_SIZE * 0.84, DIE_SIZE * 0.84, DIE_SIZE * 0.84, 3, 0.1),
      new THREE.MeshPhysicalMaterial({
        color: 0x0a84ff,
        emissive: 0x0055b3,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.76,
        roughness: 0.2
      })
    )
    this.aimGroup.add(this.aimGhostDie)

    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 36),
      new THREE.MeshBasicMaterial({
        color: 0x0a84ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false
      })
    )
    this.aimReticle.rotation.x = -Math.PI / 2
    this.aimReticle.position.y = 0.03
    this.aimGroup.add(this.aimReticle)

    this.aimCenterDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 24),
      new THREE.MeshBasicMaterial({
        color: 0x0a84ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      })
    )
    this.aimCenterDot.rotation.x = -Math.PI / 2
    this.aimCenterDot.position.y = 0.032
    this.aimGroup.add(this.aimCenterDot)

    this.aimLockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.68, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      })
    )
    this.aimLockRing.rotation.x = -Math.PI / 2
    this.aimLockRing.position.y = 0.034
    this.aimLockRing.visible = false
    this.aimGroup.add(this.aimLockRing)

    const dotGeo = new THREE.SphereGeometry(0.058, 12, 12)
    for (let i = 0; i < 11; i++) {
      const dotMat = new THREE.MeshBasicMaterial({
        color: 0x0a84ff,
        transparent: true,
        opacity: 0.86 - i * 0.04
      })
      const dot = new THREE.Mesh(dotGeo, dotMat)
      this.aimArcPoints.push(dot)
      this.aimGroup.add(dot)
    }

    // Bind intuitive pointer tap/drag-to-aim & double-tap-to-throw
    const dom = this.renderer.domElement
    dom.addEventListener('pointerdown', this.handlePointerDown)
    window.addEventListener('pointermove', this.handlePointerMove)
    window.addEventListener('pointerup', this.handlePointerUp)
    window.addEventListener('pointercancel', this.handlePointerCancel)
    dom.addEventListener('webglcontextlost', this.handleContextLost)

    this.resizeObserver = new ResizeObserver(() => this.handleResize())
    this.resizeObserver.observe(container)

    this.updateAimVisuals()
    this.scheduleNextFrame()
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault()
    this.callbacks.onContextLost?.()
  }

  private handleResize() {
    if (this.disposed) return
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private screenToFloorPoint(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera)
    const hit = new THREE.Vector3()
    return this.raycaster.ray.intersectPlane(this.floorPlane, hit) ? hit : null
  }

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.canAim || this.disposed) return
    const now = performance.now()
    const tapGap = now - this.lastTapTime
    const tapDist = Math.hypot(e.clientX - this.lastTapClient.x, e.clientY - this.lastTapClient.y)

    this.updateAimFromPointer(e.clientX, e.clientY, true)

    // Double-tap / double-click on the arena throws immediately at the targeted spot
    if (tapGap > 30 && tapGap < 290 && tapDist < 36) {
      this.lastTapTime = 0
      this.isDraggingAim = false
      this.callbacks.onThrowGesture?.(this.targetX, this.targetZ, this.aimPower)
      this.updateAimVisuals()
      return
    }

    this.lastTapTime = now
    this.lastTapClient = { x: e.clientX, y: e.clientY }
    this.isDraggingAim = true
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId)
    } catch (_err) {}
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.canAim || this.disposed) return
    if (this.isDraggingAim) {
      this.updateAimFromPointer(e.clientX, e.clientY, true)
    }
  }

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.isDraggingAim) return
    this.isDraggingAim = false
    if (!this.canAim || this.disposed) {
      this.updateAimVisuals()
      return
    }
    this.updateAimFromPointer(e.clientX, e.clientY, false)
  }

  private handlePointerCancel = () => {
    if (!this.isDraggingAim) return
    this.isDraggingAim = false
    this.callbacks.onAimChange?.(this.targetX, this.targetZ, this.aimPower, this.lockedDieFace, false)
    this.updateAimVisuals()
  }

  private resolveTargetSnap(rawX: number, rawZ: number): { x: number; z: number; lockedFace: DieFace | null } {
    const { tx, tz } = clampTargetPoint(rawX, rawZ)
    let bestVisual: DieVisual | null = null
    let bestDist = 0.56

    for (const v of this.diceVisuals.values()) {
      if (v.isDestroyed || v.isMatched) continue
      const d = Math.hypot(v.targetPos.x - tx, v.targetPos.z - tz)
      if (d < bestDist) {
        bestDist = d
        bestVisual = v
      }
    }

    if (bestVisual) {
      // Softly magnetize toward resting die center when pointing close to it
      const snapWeight = bestDist < 0.34 ? 1.0 : 0.65
      const sx = THREE.MathUtils.lerp(tx, bestVisual.targetPos.x, snapWeight)
      const sz = THREE.MathUtils.lerp(tz, bestVisual.targetPos.z, snapWeight)
      const clamped = clampTargetPoint(sx, sz)
      return { x: clamped.tx, z: clamped.tz, lockedFace: bestVisual.face }
    }

    return { x: tx, z: tz, lockedFace: null }
  }

  private updateAimFromPointer(clientX: number, clientY: number, isDragging: boolean) {
    const hit = this.screenToFloorPoint(clientX, clientY)
    if (!hit) return

    const snapped = this.resolveTargetSnap(hit.x, hit.z)
    this.targetX = snapped.x
    this.targetZ = snapped.z
    this.lockedDieFace = snapped.lockedFace

    this.callbacks.onAimChange?.(
      this.targetX,
      this.targetZ,
      this.aimPower,
      this.lockedDieFace,
      isDragging
    )
    this.updateAimVisuals()
  }

  public setTheme(isDark: boolean) {
    if (this.isDark === isDark || this.disposed) return
    this.isDark = isDark
    this.renderer.toneMappingExposure = isDark ? 1.12 : 1.06
    this.scene.environmentIntensity = isDark ? 0.85 : 0.72
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    const oldTex = this.feltTex
    this.feltTex = createArenaFeltTexture(isDark, maxAniso)
    this.feltMat.map = this.feltTex
    this.feltMat.needsUpdate = true
    oldTex.dispose()
  }

  public setAimState(
    canAim: boolean,
    isAllIn: boolean,
    targetX?: number,
    targetZ?: number,
    power?: number
  ) {
    const becameAimable = canAim && !this.canAim
    this.canAim = canAim
    this.isAllInMode = isAllIn
    if (typeof targetX === 'number') this.targetX = targetX
    if (typeof targetZ === 'number') this.targetZ = targetZ
    if (typeof power === 'number') this.aimPower = Math.max(0.15, Math.min(1.0, power))
    if (becameAimable && typeof targetX !== 'number' && typeof targetZ !== 'number') {
      this.targetX = 0
      this.targetZ = 0
    }
    if (!canAim) this.isDraggingAim = false

    const snap = this.resolveTargetSnap(this.targetX, this.targetZ)
    this.lockedDieFace = snap.lockedFace
    this.updateAimVisuals()
  }

  public setPower(power: number) {
    this.aimPower = Math.max(0.15, Math.min(1.0, power))
    this.updateAimVisuals()
  }

  public resetTargetToCenter() {
    const snap = this.resolveTargetSnap(0, 0)
    this.targetX = snap.x
    this.targetZ = snap.z
    this.lockedDieFace = snap.lockedFace
    this.callbacks.onAimChange?.(
      this.targetX,
      this.targetZ,
      this.aimPower,
      this.lockedDieFace,
      false
    )
    this.updateAimVisuals()
  }

  public getAimParams(): { targetX: number; targetZ: number; power: number; lockedFace: DieFace | null } {
    return {
      targetX: this.targetX,
      targetZ: this.targetZ,
      power: this.aimPower,
      lockedFace: this.lockedDieFace
    }
  }

  private getAimColorHex(): { main: number; emissive: number } {
    if (this.isAllInMode || this.aimPower >= 0.78) {
      return { main: 0xff453a, emissive: 0xdc2626 }
    }
    if (this.aimPower < 0.42) {
      return { main: 0x38bdf8, emissive: 0x0284c7 }
    }
    return { main: 0x0a84ff, emissive: 0x0055b3 }
  }

  private updateAimVisuals() {
    this.aimGroup.visible = this.canAim && !this.isSimulationDriving
    if (!this.aimGroup.visible) return

    const ballistic = computeBallisticLaunch(this.targetX, this.targetZ, this.aimPower)
    const { startPos, targetPos, vel, flightTime } = ballistic

    this.aimGhostDie.position.set(startPos.x, startPos.y, startPos.z)
    this.aimReticle.position.set(targetPos.x, 0.03, targetPos.z)
    this.aimCenterDot.position.set(targetPos.x, 0.032, targetPos.z)

    const { main, emissive } = this.getAimColorHex()
    const ghostMat = this.aimGhostDie.material as THREE.MeshPhysicalMaterial
    const reticleMat = this.aimReticle.material as THREE.MeshBasicMaterial
    const centerDotMat = this.aimCenterDot.material as THREE.MeshBasicMaterial

    ghostMat.color.setHex(main)
    ghostMat.emissive.setHex(emissive)
    reticleMat.color.setHex(main)
    centerDotMat.color.setHex(this.lockedDieFace ? 0xfbbf24 : main)

    if (this.lockedDieFace !== null) {
      this.aimLockRing.visible = true
      this.aimLockRing.position.set(targetPos.x, 0.035, targetPos.z)
    } else {
      this.aimLockRing.visible = false
    }

    // Exact ballistic trajectory dots matching Cannon-es world gravity
    const total = this.aimArcPoints.length
    for (let i = 0; i < total; i++) {
      const frac = (i + 1) / (total + 1)
      const t = flightTime * frac
      const x = startPos.x + vel.x * t
      const z = startPos.z + vel.z * t
      const y = Math.max(0.08, startPos.y + vel.y * t + 0.5 * GRAVITY_Y * t * t)
      const dot = this.aimArcPoints[i]
      dot.position.set(x, y, z)
      ;(dot.material as THREE.MeshBasicMaterial).color.setHex(
        i >= total - 2 && this.lockedDieFace !== null ? 0xfbbf24 : main
      )
    }
  }

  public setSimulationActive(active: boolean) {
    this.isSimulationDriving = active
    this.updateAimVisuals()
  }

  public applyPhysicsFrame(poses: Array<{ id: string; pos: Vec3Like; quat: QuatLike; liveFace: DieFace }>) {
    for (const p of poses) {
      let visual = this.diceVisuals.get(p.id)
      if (!visual) {
        visual = this.createDieMesh(p.id, p.liveFace)
        this.diceVisuals.set(p.id, visual)
        this.scene.add(visual.group)
      }
      visual.group.position.set(p.pos.x, p.pos.y, p.pos.z)
      visual.group.quaternion.set(p.quat.x, p.quat.y, p.quat.z, p.quat.w)
      visual.targetPos.set(p.pos.x, p.pos.y, p.pos.z)
      visual.targetQuat.set(p.quat.x, p.quat.y, p.quat.z, p.quat.w)
      visual.face = p.liveFace
    }
  }

  public syncArenaDice(dice: ArenaDie[], snapImmediately = false) {
    const incomingIds = new Set(dice.map((d) => d.id))

    // Remove dice no longer in arena
    for (const [id, visual] of this.diceVisuals.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(visual.group)
        visual.shellMat.dispose()
        visual.ringMat.dispose()
        this.diceVisuals.delete(id)
      }
    }

    const total = dice.length
    dice.forEach((die, idx) => {
      let visual = this.diceVisuals.get(die.id)
      if (!visual) {
        visual = this.createDieMesh(die.id, die.face)
        this.diceVisuals.set(die.id, visual)
        this.scene.add(visual.group)
        snapImmediately = true
      }

      const fallbackAngle = (idx / Math.max(1, total)) * Math.PI * 2 + 0.35
      const fallbackR = total === 1 ? 0.0 : 1.05
      const px = die.pos?.x ?? Math.cos(fallbackAngle) * fallbackR
      const py = die.pos?.y ?? DIE_HALF + 0.01
      const pz = die.pos?.z ?? Math.sin(fallbackAngle) * fallbackR
      const q = die.quat ?? quaternionForFace(die.face, fallbackAngle)

      visual.targetPos.set(px, py, pz)
      visual.targetQuat.set(q.x, q.y, q.z, q.w)
      visual.face = die.face
      visual.isMatched = Boolean(die.isMatched)
      visual.isDestroyed = Boolean(die.isDestroyed)

      if (die.isBumped && !visual.isBumped) {
        visual.bumpedUntil = performance.now() + 900
      }
      visual.isBumped = Boolean(die.isBumped)

      if (!this.isSimulationDriving && snapImmediately) {
        visual.group.position.copy(visual.targetPos)
        visual.group.quaternion.copy(visual.targetQuat)
      }
    })

    const snap = this.resolveTargetSnap(this.targetX, this.targetZ)
    this.lockedDieFace = snap.lockedFace
    this.updateAimVisuals()
  }

  public triggerImpactWave(pos: Vec3Like, intensity = 1, isDieVsDie = false) {
    const mat = new THREE.MeshBasicMaterial({
      color: isDieVsDie ? 0xf59e0b : 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    })
    const mesh = new THREE.Mesh(this.sharedWaveGeo, mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(pos.x, 0.03, pos.z)
    this.scene.add(mesh)

    this.impactWaves.push({
      mesh,
      mat,
      age: 0,
      maxAge: isDieVsDie ? 0.42 : 0.32,
      maxScale: (isDieVsDie ? 2.6 : 1.8) * Math.min(1.5, Math.max(0.7, intensity))
    })

    if (isDieVsDie) {
      this.bowlShake = Math.min(0.14, this.bowlShake + 0.045 * Math.min(2, intensity))
    }
  }

  private createDieMesh(id: string, face: DieFace): DieVisual {
    const group = new THREE.Group()

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f5f7,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1
    })

    const body = new THREE.Mesh(this.sharedBodyGeo, shellMat)
    body.castShadow = true
    body.receiveShadow = true
    group.add(body)

    const offset = DIE_HALF + 0.0025
    // Exact alignment with FACE_NORMALS: [+X:5, -X:2, +Y:'X', -Y:6, +Z:4, -Z:3]
    const placements: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
      { pos: [offset, 0, 0], rot: [0, Math.PI / 2, 0] },
      { pos: [-offset, 0, 0], rot: [0, -Math.PI / 2, 0] },
      { pos: [0, offset, 0], rot: [-Math.PI / 2, 0, 0] },
      { pos: [0, -offset, 0], rot: [Math.PI / 2, 0, 0] },
      { pos: [0, 0, offset], rot: [0, 0, 0] },
      { pos: [0, 0, -offset], rot: [0, Math.PI, 0] }
    ]

    placements.forEach((p, idx) => {
      const decal = new THREE.Mesh(this.sharedDecalGeo, this.faceMaterials[idx])
      decal.position.set(p.pos[0], p.pos[1], p.pos[2])
      decal.rotation.set(p.rot[0], p.rot[1], p.rot[2])
      body.add(decal)
    })

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false
    })
    const ringMesh = new THREE.Mesh(this.sharedHighlightGeo, ringMat)
    ringMesh.rotation.x = -Math.PI / 2
    ringMesh.position.y = -DIE_HALF + 0.04
    group.add(ringMesh)

    return {
      id,
      group,
      shellMat,
      ringMesh,
      ringMat,
      targetPos: new THREE.Vector3(),
      targetQuat: new THREE.Quaternion(),
      face,
      isMatched: false,
      isDestroyed: false,
      isBumped: false,
      bumpedUntil: 0,
      destroyProgress: 0
    }
  }

  private tick = () => {
    if (this.disposed) return

    const now = performance.now()
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTickTime) / 1000))
    this.lastTickTime = now

    // Idle aim hover pulse (spin speeds up as throw power rises)
    if (this.aimGroup.visible) {
      const spinRate = 0.8 + this.aimPower * 2.2
      this.aimGhostDie.rotation.x += dt * 1.1 * spinRate
      this.aimGhostDie.rotation.y += dt * 1.5 * spinRate
      const pulse = 1 + Math.sin(now * 0.0065) * 0.09
      this.aimReticle.scale.set(pulse, pulse, 1)
      if (this.aimLockRing.visible) {
        const lockPulse = 1 + Math.sin(now * 0.011) * 0.11
        this.aimLockRing.scale.set(lockPulse, lockPulse, 1)
      }
    }

    // Subtle stadium bowl recoil on strong collisions
    if (this.bowlShake > 0.001) {
      this.bowlGroup.position.set(
        (Math.random() - 0.5) * this.bowlShake,
        0,
        (Math.random() - 0.5) * this.bowlShake
      )
      this.bowlShake *= Math.pow(0.002, dt)
    } else if (this.bowlGroup.position.lengthSq() > 0) {
      this.bowlGroup.position.set(0, 0, 0)
    }

    // Update impact shockwaves
    for (let i = this.impactWaves.length - 1; i >= 0; i--) {
      const w = this.impactWaves[i]
      w.age += dt
      const t = w.age / w.maxAge
      if (t >= 1) {
        this.scene.remove(w.mesh)
        w.mat.dispose()
        this.impactWaves.splice(i, 1)
      } else {
        const s = 1 + t * w.maxScale
        w.mesh.scale.set(s, s, 1)
        w.mat.opacity = 0.72 * (1 - t)
      }
    }

    // Visual states per die (smooth settle, matched levitation, X vanish)
    for (const visual of this.diceVisuals.values()) {
      if (!this.isSimulationDriving) {
        visual.group.position.lerp(visual.targetPos, Math.min(1, dt * 14))
        visual.group.quaternion.slerp(visual.targetQuat, Math.min(1, dt * 14))
      }

      if (visual.isDestroyed) {
        visual.destroyProgress = Math.min(1, visual.destroyProgress + dt * 2.2)
        const scale = Math.max(0.05, 1 - visual.destroyProgress * 0.85)
        visual.group.scale.setScalar(scale)
        visual.shellMat.emissive.setHex(0xe11d48)
        visual.shellMat.emissiveIntensity = 0.55
        visual.ringMat.opacity = 0
      } else if (visual.isMatched) {
        const lift = 0.22 + Math.sin(now * 0.01) * 0.06
        if (!this.isSimulationDriving) {
          visual.group.position.y = visual.targetPos.y + lift
        }
        visual.group.scale.setScalar(1.06)
        visual.shellMat.emissive.setHex(0xf59e0b)
        visual.shellMat.emissiveIntensity = 0.35
        visual.ringMat.color.setHex(0xfbbf24)
        visual.ringMat.opacity = 0.85
      } else if (visual.bumpedUntil > now) {
        visual.shellMat.emissive.setHex(0x0095e8)
        visual.shellMat.emissiveIntensity = 0.32
        visual.ringMat.color.setHex(0x38bdf8)
        visual.ringMat.opacity = 0.65
      } else {
        visual.group.scale.setScalar(1)
        visual.shellMat.emissive.setHex(0x000000)
        visual.shellMat.emissiveIntensity = 0
        visual.ringMat.opacity = 0
      }
    }

    this.renderer.render(this.scene, this.camera)
    this.scheduleNextFrame()
  }

  private scheduleNextFrame() {
    if (this.disposed) return
    if (this.isSoftwareGl) {
      this.afterDrawTimer = window.setTimeout(() => {
        this.rafId = requestAnimationFrame(this.tick)
      }, 32)
    } else {
      this.rafId = requestAnimationFrame(this.tick)
    }
  }

  public dispose() {
    if (this.disposed) return
    this.disposed = true

    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    if (this.afterDrawTimer !== null) clearTimeout(this.afterDrawTimer)

    const dom = this.renderer.domElement
    dom.removeEventListener('pointerdown', this.handlePointerDown)
    window.removeEventListener('pointermove', this.handlePointerMove)
    window.removeEventListener('pointerup', this.handlePointerUp)
    window.removeEventListener('pointercancel', this.handlePointerCancel)
    dom.removeEventListener('webglcontextlost', this.handleContextLost)
    this.resizeObserver.disconnect()

    for (const visual of this.diceVisuals.values()) {
      this.scene.remove(visual.group)
      visual.shellMat.dispose()
      visual.ringMat.dispose()
    }
    this.diceVisuals.clear()

    for (const w of this.impactWaves) {
      this.scene.remove(w.mesh)
      w.mat.dispose()
    }
    this.impactWaves = []

    this.faceMaterials.forEach((m) => m.dispose())
    this.faceTextures.forEach((t) => t.dispose())
    this.feltTex.dispose()
    this.feltMat.dispose()
    this.sharedBodyGeo.dispose()
    this.sharedDecalGeo.dispose()
    this.sharedHighlightGeo.dispose()
    this.sharedWaveGeo.dispose()
    this.pmremTarget.dispose()
    this.renderer.dispose()

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom)
    }
  }
}
