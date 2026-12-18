import * as CANNON from 'cannon-es'
import type { ArenaDie, DieFace } from '../composables/useGame'

export const ARENA_RADIUS = 3.2
export const SAFE_INNER_RADIUS = 2.45
export const MAX_TARGET_RADIUS = 2.25
export const DIE_SIZE = 0.84
export const DIE_HALF = DIE_SIZE * 0.5
export const GRAVITY_Y = -21
export const FIXED_DT = 1 / 60
export const MAX_SIM_STEPS = 240

export interface Vec3Like {
  x: number
  y: number
  z: number
}

export interface QuatLike {
  x: number
  y: number
  z: number
  w: number
}

export interface DieLaunchState {
  id: string
  pos: Vec3Like
  quat: QuatLike
  vel: Vec3Like
  angVel: Vec3Like
  isNew: boolean
}

export interface BumpedEvent {
  id: string
  prevFace: DieFace
  nextFace: DieFace
}

export interface BallisticLaunchInfo {
  startPos: Vec3Like
  targetPos: Vec3Like
  dir: { x: number; z: number }
  vel: Vec3Like
  flightTime: number
  clampedPower: number
}

// Local face normals matching Three.js BoxGeometry material array order: [+X, -X, +Y, -Y, +Z, -Z]
export const FACE_NORMALS: Array<{ face: DieFace; nx: number; ny: number; nz: number }> = [
  { face: 5, nx: 1, ny: 0, nz: 0 },
  { face: 2, nx: -1, ny: 0, nz: 0 },
  { face: 'X', nx: 0, ny: 1, nz: 0 },
  { face: 6, nx: 0, ny: -1, nz: 0 },
  { face: 4, nx: 0, ny: 0, nz: 1 },
  { face: 3, nx: 0, ny: 0, nz: -1 }
]

export function createSeededRng(seed: number): () => number {
  let a = (Number(seed) || Date.now()) >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function clampTargetPoint(targetX: number, targetZ: number): { tx: number; tz: number } {
  let tx = Number.isFinite(Number(targetX)) ? Number(targetX) : 0
  let tz = Number.isFinite(Number(targetZ)) ? Number(targetZ) : 0
  const r = Math.hypot(tx, tz)
  if (r > MAX_TARGET_RADIUS) {
    const s = MAX_TARGET_RADIUS / r
    tx *= s
    tz *= s
  }
  return { tx, tz }
}

export function computeBallisticLaunch(
  targetX: number,
  targetZ: number,
  power: number
): BallisticLaunchInfo {
  const { tx, tz } = clampTargetPoint(targetX, targetZ)
  const clampedPower = Math.max(0.15, Math.min(1.0, Number(power) || 0.72))

  const startX = Math.max(-1.15, Math.min(1.15, tx * 0.42))
  const startZ = Math.sqrt(Math.max(1.85, 2.28 * 2.28 - startX * startX))
  const startY = 1.24

  const dx = tx - startX
  const dz = tz - startZ
  const dist = Math.max(0.45, Math.hypot(dx, dz))
  const ux = dx / dist
  const uz = dz / dist

  const tBase = 0.56 - clampedPower * 0.37
  const flightTime = Math.max(0.16, tBase * (0.62 + dist / 3.8))
  const impactY = DIE_HALF + 0.04

  const dragBoost = 1 + 0.045 * flightTime
  const horizSpeed = (dist / flightTime) * dragBoost
  const vy = (impactY - startY - 0.5 * GRAVITY_Y * flightTime * flightTime) / flightTime

  return {
    startPos: { x: startX, y: startY, z: startZ },
    targetPos: { x: tx, y: impactY, z: tz },
    dir: { x: ux, z: uz },
    vel: { x: ux * horizSpeed, y: vy, z: uz * horizSpeed },
    flightTime,
    clampedPower
  }
}

export function readTopFace(q: QuatLike): DieFace {
  const { x, y, z, w } = q
  let bestFace: DieFace = 'X'
  let bestY = -Infinity

  for (let i = 0; i < FACE_NORMALS.length; i++) {
    const f = FACE_NORMALS[i]
    const ix = w * f.nx + y * f.nz - z * f.ny
    const iy = w * f.ny + z * f.nx - x * f.nz
    const iz = w * f.nz + x * f.ny - y * f.nx
    const iw = -x * f.nx - y * f.ny - z * f.nz
    const wy = iy * w + iw * -y + iz * -x - ix * -z

    if (wy > bestY) {
      bestY = wy
      bestFace = f.face
    }
  }
  return bestFace
}

export function quaternionForFace(face: DieFace, yaw = 0): QuatLike {
  const base = new CANNON.Quaternion()
  switch (face) {
    case 'X':
      base.set(0, 0, 0, 1)
      break
    case 6:
      base.setFromEuler(Math.PI, 0, 0)
      break
    case 5:
      base.setFromEuler(0, 0, Math.PI / 2)
      break
    case 2:
      base.setFromEuler(0, 0, -Math.PI / 2)
      break
    case 4:
      base.setFromEuler(-Math.PI / 2, 0, 0)
      break
    case 3:
      base.setFromEuler(Math.PI / 2, 0, 0)
      break
  }
  const spin = new CANNON.Quaternion()
  spin.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw)
  const out = spin.mult(base)
  return { x: out.x, y: out.y, z: out.z, w: out.w }
}

export function createArenaBowlWorld() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, GRAVITY_Y, 0)
  })
  world.broadphase = new CANNON.SAPBroadphase(world)
  world.allowSleep = false

  const feltMat = new CANNON.Material('felt')
  const wallMat = new CANNON.Material('wall')
  const dieMat = new CANNON.Material('die')

  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, feltMat, {
      friction: 0.34,
      restitution: 0.40
    })
  )
  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, wallMat, {
      friction: 0.20,
      restitution: 0.68
    })
  )
  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, dieMat, {
      friction: 0.28,
      restitution: 0.86
    })
  )

  const floorBody = new CANNON.Body({
    mass: 0,
    material: feltMat,
    shape: new CANNON.Plane()
  })
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  world.addBody(floorBody)

  const segments = 28
  const wallSlopeShape = new CANNON.Box(new CANNON.Vec3(0.22, 0.74, 0.48))
  const rimVerticalShape = new CANNON.Box(new CANNON.Vec3(0.22, 2.2, 0.52))

  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    const cos = Math.cos(theta)
    const sin = Math.sin(theta)

    const slopeRadius = ARENA_RADIUS + 0.26
    const slopeBody = new CANNON.Body({ mass: 0, material: wallMat })
    slopeBody.addShape(wallSlopeShape)
    slopeBody.position.set(cos * slopeRadius, 0.42, sin * slopeRadius)
    const qYaw = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -theta)
    const qTilt = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), -0.35)
    slopeBody.quaternion = qYaw.mult(qTilt)
    world.addBody(slopeBody)

    const rimRadius = ARENA_RADIUS + 0.58
    const rimBody = new CANNON.Body({ mass: 0, material: wallMat })
    rimBody.addShape(rimVerticalShape)
    rimBody.position.set(cos * rimRadius, 1.9, sin * rimRadius)
    rimBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -theta)
    world.addBody(rimBody)
  }

  const ceilingBody = new CANNON.Body({
    mass: 0,
    material: wallMat,
    shape: new CANNON.Plane()
  })
  ceilingBody.position.set(0, 4.5, 0)
  ceilingBody.quaternion.setFromEuler(Math.PI / 2, 0, 0)
  world.addBody(ceilingBody)

  return { world, dieMat }
}

export function buildLocalLaunchStates(params: {
  existingDice: ArenaDie[]
  newDiceIds: string[]
  targetX: number
  targetZ: number
  power: number
  seed: number
}): {
  launchStates: DieLaunchState[]
  existingPoses: Array<{ id: string; pos: Vec3Like; quat: QuatLike; prevFace: DieFace }>
} {
  const rng = createSeededRng(params.seed)
  const ballistic = computeBallisticLaunch(params.targetX, params.targetZ, params.power)
  const { startPos, dir, vel, clampedPower } = ballistic
  const count = params.newDiceIds.length
  const perpX = -dir.z
  const perpZ = dir.x

  const faces: DieFace[] = [2, 3, 4, 5, 6, 'X']
  const launchStates: DieLaunchState[] = []

  for (let i = 0; i < count; i++) {
    const lateralIndex = count === 1 ? 0 : i - (count - 1) / 2
    const lateralOffset =
      count === 1
        ? (rng() - 0.5) * 0.14
        : lateralIndex * 0.78 + (rng() - 0.5) * 0.16
    const radialJitter = count === 1 ? 0 : (rng() - 0.5) * 0.24

    const px = startPos.x - dir.x * radialJitter + perpX * lateralOffset
    const pz = startPos.z - dir.z * radialJitter + perpZ * lateralOffset
    const py = startPos.y + (count > 1 ? (i % 2) * 0.42 + rng() * 0.18 : 0)

    const lateralSpread = count === 1 ? (rng() - 0.5) * 0.48 : (rng() - 0.5) * 2.1
    const speedScale = count === 1 ? 0.97 + rng() * 0.06 : 0.9 + rng() * 0.2
    const vx = vel.x * speedScale + perpX * lateralSpread
    const vz = vel.z * speedScale + perpZ * lateralSpread
    const vy = vel.y + (count === 1 ? (rng() - 0.5) * 0.3 : (rng() - 0.5) * 1.1)

    const randomFace = faces[Math.floor(rng() * 6)]
    const quat = quaternionForFace(randomFace, rng() * Math.PI * 2)

    const spinMag = 7 + clampedPower * 16
    const angVel = {
      x: dir.z * spinMag + (rng() - 0.5) * 8,
      y: (rng() - 0.5) * 10,
      z: -dir.x * spinMag + (rng() - 0.5) * 8
    }

    launchStates.push({
      id: params.newDiceIds[i],
      pos: { x: px, y: py, z: pz },
      quat,
      vel: { x: vx, y: vy, z: vz },
      angVel,
      isNew: true
    })
  }

  const existingPoses = params.existingDice.map((d, idx) => {
    if (d.pos && d.quat) {
      return { id: d.id, pos: d.pos, quat: d.quat, prevFace: d.face }
    }
    const a = (idx / Math.max(1, params.existingDice.length)) * Math.PI * 2 + 0.35
    const r = params.existingDice.length === 1 ? 0.0 : 1.05
    return {
      id: d.id,
      pos: { x: Math.cos(a) * r, y: DIE_HALF + 0.02, z: Math.sin(a) * r },
      quat: quaternionForFace(d.face, a),
      prevFace: d.face
    }
  })

  return { launchStates, existingPoses }
}

function applyDeterministicDieCollisionImpulse(
  bodyA: CANNON.Body,
  bodyB: CANNON.Body,
  impactSpeed: number,
  currentStep: number,
  lastStepMap: Map<number, number>,
  strikeImpact: boolean
) {
  if (!strikeImpact) return
  if (impactSpeed < 2.8) return
  if (bodyA.mass === 0 || bodyB.mass === 0) return

  const lastA = lastStepMap.get(bodyA.id) ?? -99
  const lastB = lastStepMap.get(bodyB.id) ?? -99
  if (currentStep - lastA < 8 && currentStep - lastB < 8) return

  lastStepMap.set(bodyA.id, currentStep)
  lastStepMap.set(bodyB.id, currentStep)

  let dx = bodyB.position.x - bodyA.position.x
  let dz = bodyB.position.z - bodyA.position.z
  const len = Math.max(0.05, Math.hypot(dx, dz))
  dx /= len
  dz /= len

  const tx = -dz
  const tz = dx

  const strength = Math.max(0, Math.min(1.65, (impactSpeed - 5.8) / 3.6))
  if (strength <= 0.04) return

  const popY = 1.6 + strength * 2.9
  const spinTorque = 6.5 + strength * 12.5
  const pushXZ = 0.7 + strength * 1.45

  bodyB.velocity.y = Math.max(bodyB.velocity.y, 0.5) + popY
  bodyB.velocity.x += dx * pushXZ
  bodyB.velocity.z += dz * pushXZ
  bodyB.angularVelocity.x += tx * spinTorque + dx * 3.5
  bodyB.angularVelocity.z += tz * spinTorque + dz * 3.5
  bodyB.angularVelocity.y += strength * 4.5

  bodyA.velocity.y = Math.max(bodyA.velocity.y, 0.4) + popY * 0.92
  bodyA.velocity.x -= dx * pushXZ * 0.95
  bodyA.velocity.z -= dz * pushXZ * 0.95
  bodyA.angularVelocity.x -= tx * spinTorque * 0.92 - dx * 2.8
  bodyA.angularVelocity.z -= tz * spinTorque * 0.92 - dz * 2.8
  bodyA.angularVelocity.y -= strength * 3.6
}

export interface TrackedPhysicsDie {
  id: string
  body: CANNON.Body
  isNew: boolean
  prevFace: DieFace | null
  currentLiveFace: DieFace
}

export interface ActiveThrowSimulation {
  step: (dt: number) => boolean
  getTracked: () => TrackedPhysicsDie[]
  buildSettledResult: () => {
    settledDice: ArenaDie[]
    bumpedEvents: BumpedEvent[]
  }
}

export function startLiveThrowSimulation(params: {
  existingPoses: Array<{ id: string; pos: Vec3Like; quat: QuatLike; prevFace: DieFace }>
  launchStates: DieLaunchState[]
  strikeImpact: boolean
  onCollide?: (impactSpeed: number, pos: Vec3Like, isDieVsDie: boolean) => void
  onFaceFlip?: (dieId: string, prevFace: DieFace, nextFace: DieFace, pos: Vec3Like) => void
}): ActiveThrowSimulation {
  const { world, dieMat } = createArenaBowlWorld()
  const dieShape = new CANNON.Box(new CANNON.Vec3(DIE_HALF, DIE_HALF, DIE_HALF))
  const tracked: TrackedPhysicsDie[] = []
  const dieBodyIds = new Set<number>()
  const bodyById = new Map<number, CANNON.Body>()
  const lastImpulseStep = new Map<number, number>()
  const pendingImpulses: Array<{ a: CANNON.Body; b: CANNON.Body; impact: number }> = []
  let stepsRun = 0
  let lastClackStep = -10

  const attachCollideListener = (body: CANNON.Body) => {
    body.addEventListener('collide', (ev: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal())
      const isDieVsDie = dieBodyIds.has(ev.body.id)

      if (isDieVsDie && body.id < ev.body.id && impact >= 2.8) {
        const other = bodyById.get(ev.body.id)
        if (other) {
          pendingImpulses.push({ a: body, b: other, impact })
        }
      }

      if (impact < 1.35) return
      if (stepsRun - lastClackStep < 3) return
      lastClackStep = stepsRun
      params.onCollide?.(
        impact,
        { x: body.position.x, y: body.position.y, z: body.position.z },
        isDieVsDie
      )
    })
  }

  for (const ex of params.existingPoses) {
    const body = new CANNON.Body({
      mass: params.strikeImpact ? 1.0 : 0,
      material: dieMat,
      shape: dieShape,
      linearDamping: 0.08,
      angularDamping: 0.12
    })
    body.position.set(ex.pos.x, ex.pos.y, ex.pos.z)
    body.quaternion.set(ex.quat.x, ex.quat.y, ex.quat.z, ex.quat.w)
    dieBodyIds.add(body.id)
    bodyById.set(body.id, body)
    attachCollideListener(body)
    world.addBody(body)
    tracked.push({
      id: ex.id,
      body,
      isNew: false,
      prevFace: ex.prevFace,
      currentLiveFace: ex.prevFace
    })
  }

  for (const launch of params.launchStates) {
    const body = new CANNON.Body({
      mass: 1.0,
      material: dieMat,
      shape: dieShape,
      linearDamping: 0.08,
      angularDamping: 0.12
    })
    body.position.set(launch.pos.x, launch.pos.y, launch.pos.z)
    body.quaternion.set(launch.quat.x, launch.quat.y, launch.quat.z, launch.quat.w)
    body.velocity.set(launch.vel.x, launch.vel.y, launch.vel.z)
    body.angularVelocity.set(launch.angVel.x, launch.angVel.y, launch.angVel.z)
    dieBodyIds.add(body.id)
    bodyById.set(body.id, body)
    attachCollideListener(body)
    world.addBody(body)
    tracked.push({
      id: launch.id,
      body,
      isNew: true,
      prevFace: null,
      currentLiveFace: readTopFace(launch.quat)
    })
  }

  let accumulator = 0
  let calmFrames = 0
  let finished = false

  const step = (dt: number): boolean => {
    if (finished) return true
    accumulator += Math.min(dt, 0.05)

    while (accumulator >= FIXED_DT && stepsRun < MAX_SIM_STEPS) {
      pendingImpulses.length = 0
      const stepIndex = stepsRun
      world.step(FIXED_DT)
      stepsRun++
      accumulator -= FIXED_DT

      if (pendingImpulses.length > 0) {
        for (const hit of pendingImpulses) {
          applyDeterministicDieCollisionImpulse(
            hit.a,
            hit.b,
            hit.impact,
            stepIndex,
            lastImpulseStep,
            params.strikeImpact
          )
        }
      }

      let maxSpeedSq = 0
      let maxAngSq = 0
      for (const item of tracked) {
        if (item.body.mass === 0) continue
        maxSpeedSq = Math.max(maxSpeedSq, item.body.velocity.lengthSquared())
        maxAngSq = Math.max(maxAngSq, item.body.angularVelocity.lengthSquared())

        const liveFace = readTopFace({
          x: item.body.quaternion.x,
          y: item.body.quaternion.y,
          z: item.body.quaternion.z,
          w: item.body.quaternion.w
        })
        if (liveFace !== item.currentLiveFace) {
          const prev = item.currentLiveFace
          item.currentLiveFace = liveFace
          params.onFaceFlip?.(item.id, prev, liveFace, {
            x: item.body.position.x,
            y: item.body.position.y,
            z: item.body.position.z
          })
        }
      }

      if (stepsRun > 32 && maxSpeedSq < 0.015 && maxAngSq < 0.03) {
        calmFrames++
        if (calmFrames >= 12) {
          finished = true
          break
        }
      } else {
        calmFrames = 0
      }
    }

    if (stepsRun >= MAX_SIM_STEPS) {
      finished = true
    }

    return finished
  }

  const buildSettledResult = () => {
    const bumpedEvents: BumpedEvent[] = []
    const settledDice: ArenaDie[] = tracked.map((item) => {
      const px = item.body.position.x
      const pz = item.body.position.z
      const r = Math.hypot(px, pz)
      let finalX = px
      let finalZ = pz
      if (r > SAFE_INNER_RADIUS) {
        const s = SAFE_INNER_RADIUS / r
        finalX *= s
        finalZ *= s
      }
      const finalY = Math.max(DIE_HALF, Math.min(1.6, item.body.position.y))
      const q = {
        x: item.body.quaternion.x,
        y: item.body.quaternion.y,
        z: item.body.quaternion.z,
        w: item.body.quaternion.w
      }
      const face = readTopFace(q)
      const isBumped = Boolean(
        params.strikeImpact && !item.isNew && item.prevFace !== null && face !== item.prevFace
      )
      if (isBumped && item.prevFace !== null) {
        bumpedEvents.push({
          id: item.id,
          prevFace: item.prevFace,
          nextFace: face
        })
      }

      return {
        id: item.id,
        face,
        isNew: item.isNew,
        isBumped,
        isMatched: false,
        isDestroyed: false,
        pos: { x: finalX, y: finalY, z: finalZ },
        quat: q
      }
    })

    return { settledDice, bumpedEvents }
  }

  return {
    step,
    getTracked: () => tracked,
    buildSettledResult
  }
}

export function simulateLocalThrow(params: {
  existingDice: ArenaDie[]
  newDiceIds: string[]
  targetX: number
  targetZ: number
  power: number
  strikeImpact: boolean
  seed: number
}) {
  const { launchStates, existingPoses } = buildLocalLaunchStates({
    existingDice: params.existingDice,
    newDiceIds: params.newDiceIds,
    targetX: params.targetX,
    targetZ: params.targetZ,
    power: params.power,
    seed: params.seed
  })

  const sim = startLiveThrowSimulation({
    existingPoses,
    launchStates,
    strikeImpact: params.strikeImpact
  })

  let guard = 0
  while (!sim.step(FIXED_DT) && guard < MAX_SIM_STEPS + 5) {
    guard++
  }

  const { settledDice, bumpedEvents } = sim.buildSettledResult()
  const settleMs = Math.max(950, Math.min(2800, Math.round(guard * FIXED_DT * 1000) + 150))

  return {
    launchStates,
    existingPoses,
    settledDice,
    bumpedEvents,
    settleMs
  }
}
