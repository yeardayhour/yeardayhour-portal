import * as CANNON from 'cannon-es'
import type { ArenaDie, DieFace } from '../composables/useGame'

export const ARENA_RADIUS = 3.2
export const SAFE_INNER_RADIUS = 2.45
export const DIE_SIZE = 0.84
export const DIE_HALF = DIE_SIZE * 0.5
export const FIXED_DT = 1 / 60
export const MAX_SIM_STEPS = 220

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
    gravity: new CANNON.Vec3(0, -28, 0)
  })
  world.broadphase = new CANNON.SAPBroadphase(world)
  world.allowSleep = false

  const feltMat = new CANNON.Material('felt')
  const wallMat = new CANNON.Material('wall')
  const dieMat = new CANNON.Material('die')

  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, feltMat, {
      friction: 0.48,
      restitution: 0.34
    })
  )
  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, wallMat, {
      friction: 0.24,
      restitution: 0.62
    })
  )
  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, dieMat, {
      friction: 0.22,
      restitution: 0.72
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
  const wallSlopeShape = new CANNON.Box(new CANNON.Vec3(0.45, 0.75, 0.52))
  const rimVerticalShape = new CANNON.Box(new CANNON.Vec3(0.25, 2.2, 0.55))

  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    const cos = Math.cos(theta)
    const sin = Math.sin(theta)

    const slopeRadius = ARENA_RADIUS - 0.12
    const slopeBody = new CANNON.Body({ mass: 0, material: wallMat })
    slopeBody.addShape(wallSlopeShape)
    slopeBody.position.set(cos * slopeRadius, 0.32, sin * slopeRadius)
    const qYaw = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -theta)
    const qTilt = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), 0.58)
    slopeBody.quaternion = qYaw.mult(qTilt)
    world.addBody(slopeBody)

    const rimRadius = ARENA_RADIUS + 0.38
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
  ceilingBody.position.set(0, 4.4, 0)
  ceilingBody.quaternion.setFromEuler(Math.PI / 2, 0, 0)
  world.addBody(ceilingBody)

  return { world, dieMat }
}

export function buildLocalLaunchStates(params: {
  existingDice: ArenaDie[]
  newDiceIds: string[]
  aimAngle: number
  power: number
  seed: number
}): {
  launchStates: DieLaunchState[]
  existingPoses: Array<{ id: string; pos: Vec3Like; quat: QuatLike; prevFace: DieFace }>
} {
  const rng = createSeededRng(params.seed)
  const clampedPower = Math.max(0.35, Math.min(1.0, params.power || 0.72))
  const count = params.newDiceIds.length
  const baseLaunchR = count > 1 ? 2.15 : 2.35

  const dirX = Math.cos(params.aimAngle)
  const dirZ = Math.sin(params.aimAngle)
  const perpX = -dirZ
  const perpZ = dirX

  const faces: DieFace[] = [2, 3, 4, 5, 6, 'X']
  const launchStates: DieLaunchState[] = []

  for (let i = 0; i < count; i++) {
    const lateralIndex = count === 1 ? 0 : i - (count - 1) / 2
    const lateralOffset =
      count === 1
        ? (rng() - 0.5) * 0.35
        : lateralIndex * 0.92 + (rng() - 0.5) * 0.16
    const radialJitter = (rng() - 0.5) * 0.25

    const px = -dirX * (baseLaunchR + radialJitter) + perpX * lateralOffset
    const pz = -dirZ * (baseLaunchR + radialJitter) + perpZ * lateralOffset
    const py = 1.45 + (i % 2) * 0.55 + rng() * 0.22

    const speed = (6.8 + clampedPower * 4.9) * (0.94 + rng() * 0.14)
    const vx = dirX * speed + perpX * (rng() - 0.5) * 1.4
    const vz = dirZ * speed + perpZ * (rng() - 0.5) * 1.4
    const vy = -1.6 + rng() * 1.8

    const randomFace = faces[Math.floor(rng() * 6)]
    const quat = quaternionForFace(randomFace, rng() * Math.PI * 2)

    const spinMag = 10 + clampedPower * 9
    const angVel = {
      x: dirZ * spinMag + (rng() - 0.5) * 9,
      y: (rng() - 0.5) * 10,
      z: -dirX * spinMag + (rng() - 0.5) * 9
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
    const r = params.existingDice.length === 1 ? 0.15 : 1.05
    return {
      id: d.id,
      pos: { x: Math.cos(a) * r, y: DIE_HALF + 0.02, z: Math.sin(a) * r },
      quat: quaternionForFace(d.face, a),
      prevFace: d.face
    }
  })

  return { launchStates, existingPoses }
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
  let lastClackAt = 0

  const attachCollideListener = (body: CANNON.Body) => {
    body.addEventListener('collide', (ev: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal())
      if (impact < 1.35) return
      const now = performance.now()
      if (now - lastClackAt < 38) return
      lastClackAt = now
      const isDieVsDie = dieBodyIds.has(ev.body.id)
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
      linearDamping: 0.24,
      angularDamping: 0.26
    })
    body.position.set(ex.pos.x, ex.pos.y, ex.pos.z)
    body.quaternion.set(ex.quat.x, ex.quat.y, ex.quat.z, ex.quat.w)
    dieBodyIds.add(body.id)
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
      linearDamping: 0.22,
      angularDamping: 0.24
    })
    body.position.set(launch.pos.x, launch.pos.y, launch.pos.z)
    body.quaternion.set(launch.quat.x, launch.quat.y, launch.quat.z, launch.quat.w)
    body.velocity.set(launch.vel.x, launch.vel.y, launch.vel.z)
    body.angularVelocity.set(launch.angVel.x, launch.angVel.y, launch.angVel.z)
    dieBodyIds.add(body.id)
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
  let stepsRun = 0
  let calmFrames = 0
  let finished = false

  const step = (dt: number): boolean => {
    if (finished) return true
    accumulator += Math.min(dt, 0.05)

    while (accumulator >= FIXED_DT && stepsRun < MAX_SIM_STEPS) {
      world.step(FIXED_DT)
      accumulator -= FIXED_DT
      stepsRun++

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
  aimAngle: number
  power: number
  strikeImpact: boolean
  seed: number
}) {
  const { launchStates, existingPoses } = buildLocalLaunchStates({
    existingDice: params.existingDice,
    newDiceIds: params.newDiceIds,
    aimAngle: params.aimAngle,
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
  const settleMs = Math.max(950, Math.min(2500, Math.round(guard * FIXED_DT * 1000) + 140))

  return {
    launchStates,
    existingPoses,
    settledDice,
    bumpedEvents,
    settleMs
  }
}

