import * as CANNON from 'cannon-es';

export const ARENA_RADIUS = 3.2;
export const SAFE_INNER_RADIUS = 2.45;
export const DIE_SIZE = 0.84;
export const DIE_HALF = DIE_SIZE * 0.5;
export const FIXED_DT = 1 / 60;
export const MAX_SIM_STEPS = 220;

// Local face normals matching Three.js BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
export const FACE_NORMALS = [
  { face: 5, nx: 1, ny: 0, nz: 0 },
  { face: 2, nx: -1, ny: 0, nz: 0 },
  { face: 'X', nx: 0, ny: 1, nz: 0 },
  { face: 6, nx: 0, ny: -1, nz: 0 },
  { face: 4, nx: 0, ny: 0, nz: 1 },
  { face: 3, nx: 0, ny: 0, nz: -1 }
];

export function createSeededRng(seed) {
  let a = (Number(seed) || Date.now()) >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function readTopFace(q) {
  // Compute world Y component of each local face normal rotated by quaternion q
  const { x, y, z, w } = q;
  let bestFace = 'X';
  let bestY = -Infinity;

  for (let i = 0; i < FACE_NORMALS.length; i++) {
    const f = FACE_NORMALS[i];
    // q * v * q^-1 -> Y component only:
    const ix = w * f.nx + y * f.nz - z * f.ny;
    const iy = w * f.ny + z * f.nx - x * f.nz;
    const iz = w * f.nz + x * f.ny - y * f.nx;
    const iw = -x * f.nx - y * f.ny - z * f.nz;
    const wy = iy * w + iw * -y + iz * -x - ix * -z;

    if (wy > bestY) {
      bestY = wy;
      bestFace = f.face;
    }
  }
  return bestFace;
}

export function quaternionForFace(face, yaw = 0) {
  // Base rotation aligning requested face normal with +Y
  const base = new CANNON.Quaternion();
  switch (face) {
    case 'X':
      base.set(0, 0, 0, 1);
      break;
    case 6:
      base.setFromEuler(Math.PI, 0, 0);
      break;
    case 5:
      base.setFromEuler(0, 0, Math.PI / 2);
      break;
    case 2:
      base.setFromEuler(0, 0, -Math.PI / 2);
      break;
    case 4:
      base.setFromEuler(-Math.PI / 2, 0, 0);
      break;
    case 3:
      base.setFromEuler(Math.PI / 2, 0, 0);
      break;
    default:
      base.set(0, 0, 0, 1);
  }
  const spin = new CANNON.Quaternion();
  spin.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
  const out = spin.mult(base);
  return { x: out.x, y: out.y, z: out.z, w: out.w };
}

export function createArenaBowlWorld() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -28, 0)
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = false;

  const feltMat = new CANNON.Material('felt');
  const wallMat = new CANNON.Material('wall');
  const dieMat = new CANNON.Material('die');

  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, feltMat, {
      friction: 0.48,
      restitution: 0.34
    })
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, wallMat, {
      friction: 0.24,
      restitution: 0.62
    })
  );
  world.addContactMaterial(
    new CANNON.ContactMaterial(dieMat, dieMat, {
      friction: 0.22,
      restitution: 0.72
    })
  );

  // Arena felt floor at y = 0
  const floorBody = new CANNON.Body({
    mass: 0,
    material: feltMat,
    shape: new CANNON.Plane()
  });
  floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floorBody);

  // Sloped circular stadium bowl walls + tall containment rim
  const segments = 28;
  const wallSlopeShape = new CANNON.Box(new CANNON.Vec3(0.45, 0.75, 0.52));
  const rimVerticalShape = new CANNON.Box(new CANNON.Vec3(0.25, 2.2, 0.55));

  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Angled inner ramp
    const slopeRadius = ARENA_RADIUS - 0.12;
    const slopeBody = new CANNON.Body({ mass: 0, material: wallMat });
    slopeBody.addShape(wallSlopeShape);
    slopeBody.position.set(cos * slopeRadius, 0.32, sin * slopeRadius);
    const qYaw = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -theta);
    const qTilt = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), 0.58);
    slopeBody.quaternion = qYaw.mult(qTilt);
    world.addBody(slopeBody);

    // Outer containment barrier so fast dice rebound cleanly back into the bowl
    const rimRadius = ARENA_RADIUS + 0.38;
    const rimBody = new CANNON.Body({ mass: 0, material: wallMat });
    rimBody.addShape(rimVerticalShape);
    rimBody.position.set(cos * rimRadius, 1.9, sin * rimRadius);
    rimBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -theta);
    world.addBody(rimBody);
  }

  // Safety ceiling so even max-power vertical ricochets stay inside the bowl
  const ceilingBody = new CANNON.Body({
    mass: 0,
    material: wallMat,
    shape: new CANNON.Plane()
  });
  ceilingBody.position.set(0, 4.4, 0);
  ceilingBody.quaternion.setFromEuler(Math.PI / 2, 0, 0);
  world.addBody(ceilingBody);

  return { world, dieMat };
}

export function buildLaunchStates({
  existingDice,
  newDiceIds,
  aimAngle,
  power,
  seed
}) {
  const rng = createSeededRng(seed);
  const clampedPower = Math.max(0.35, Math.min(1.0, Number(power) || 0.72));
  const count = newDiceIds.length;
  const baseLaunchR = count > 1 ? 2.15 : 2.35;

  const dirX = Math.cos(aimAngle);
  const dirZ = Math.sin(aimAngle);
  const perpX = -dirZ;
  const perpZ = dirX;

  // Spread newly thrown dice neatly behind the rim so multi-dice throws don't overlap
  const launchStates = [];
  for (let i = 0; i < count; i++) {
    const lateralIndex = count === 1 ? 0 : i - (count - 1) / 2;
    const lateralOffset = count === 1
      ? (rng() - 0.5) * 0.35
      : lateralIndex * 0.92 + (rng() - 0.5) * 0.16;
    const radialJitter = (rng() - 0.5) * 0.25;

    const px = -dirX * (baseLaunchR + radialJitter) + perpX * lateralOffset;
    const pz = -dirZ * (baseLaunchR + radialJitter) + perpZ * lateralOffset;
    const py = 1.45 + (i % 2) * 0.55 + rng() * 0.22;

    const speed = (6.8 + clampedPower * 4.9) * (0.94 + rng() * 0.14);
    const vx = dirX * speed + perpX * (rng() - 0.5) * 1.4;
    const vz = dirZ * speed + perpZ * (rng() - 0.5) * 1.4;
    const vy = -1.6 + rng() * 1.8;

    const randomFace = [2, 3, 4, 5, 6, 'X'][Math.floor(rng() * 6)];
    const quat = quaternionForFace(randomFace, rng() * Math.PI * 2);

    const spinMag = 10 + clampedPower * 9;
    const angVel = {
      x: (dirZ * spinMag) + (rng() - 0.5) * 9,
      y: (rng() - 0.5) * 10,
      z: (-dirX * spinMag) + (rng() - 0.5) * 9
    };

    launchStates.push({
      id: newDiceIds[i],
      pos: { x: px, y: py, z: pz },
      quat,
      vel: { x: vx, y: vy, z: vz },
      angVel,
      isNew: true
    });
  }

  const existingPoses = existingDice.map((d, idx) => {
    if (d.pos && d.quat) {
      return { id: d.id, pos: d.pos, quat: d.quat, prevFace: d.face };
    }
    const a = (idx / Math.max(1, existingDice.length)) * Math.PI * 2 + 0.35;
    const r = existingDice.length === 1 ? 0.15 : 1.05;
    return {
      id: d.id,
      pos: { x: Math.cos(a) * r, y: DIE_HALF + 0.02, z: Math.sin(a) * r },
      quat: quaternionForFace(d.face, a),
      prevFace: d.face
    };
  });

  return { launchStates, existingPoses };
}

export function simulateServerThrow({
  existingDice,
  newDiceIds,
  aimAngle,
  power,
  strikeImpact,
  seed
}) {
  const { world, dieMat } = createArenaBowlWorld();
  const { launchStates, existingPoses } = buildLaunchStates({
    existingDice,
    newDiceIds,
    aimAngle,
    power,
    seed
  });

  const dieShape = new CANNON.Box(new CANNON.Vec3(DIE_HALF, DIE_HALF, DIE_HALF));
  const tracked = [];

  for (const ex of existingPoses) {
    const body = new CANNON.Body({
      mass: strikeImpact ? 1.0 : 0,
      material: dieMat,
      shape: dieShape,
      linearDamping: 0.24,
      angularDamping: 0.26
    });
    body.position.set(ex.pos.x, ex.pos.y, ex.pos.z);
    body.quaternion.set(ex.quat.x, ex.quat.y, ex.quat.z, ex.quat.w);
    world.addBody(body);
    tracked.push({
      id: ex.id,
      body,
      isNew: false,
      prevFace: ex.prevFace
    });
  }

  for (const launch of launchStates) {
    const body = new CANNON.Body({
      mass: 1.0,
      material: dieMat,
      shape: dieShape,
      linearDamping: 0.22,
      angularDamping: 0.24
    });
    body.position.set(launch.pos.x, launch.pos.y, launch.pos.z);
    body.quaternion.set(launch.quat.x, launch.quat.y, launch.quat.z, launch.quat.w);
    body.velocity.set(launch.vel.x, launch.vel.y, launch.vel.z);
    body.angularVelocity.set(launch.angVel.x, launch.angVel.y, launch.angVel.z);
    world.addBody(body);
    tracked.push({
      id: launch.id,
      body,
      isNew: true,
      prevFace: null
    });
  }

  let calmFrames = 0;
  let stepsRun = 0;

  for (let step = 0; step < MAX_SIM_STEPS; step++) {
    world.step(FIXED_DT);
    stepsRun = step + 1;

    let maxSpeedSq = 0;
    let maxAngSq = 0;
    for (const item of tracked) {
      if (item.body.mass === 0) continue;
      maxSpeedSq = Math.max(maxSpeedSq, item.body.velocity.lengthSquared());
      maxAngSq = Math.max(maxAngSq, item.body.angularVelocity.lengthSquared());
    }

    if (stepsRun > 32 && maxSpeedSq < 0.015 && maxAngSq < 0.03) {
      calmFrames++;
      if (calmFrames >= 12) break;
    } else {
      calmFrames = 0;
    }
  }

  const bumpedEvents = [];
  const settledDice = tracked.map((item) => {
    // Clamp softly within arena felt bounds for clean rendering
    const px = item.body.position.x;
    const pz = item.body.position.z;
    const r = Math.hypot(px, pz);
    let finalX = px;
    let finalZ = pz;
    if (r > SAFE_INNER_RADIUS) {
      const s = SAFE_INNER_RADIUS / r;
      finalX *= s;
      finalZ *= s;
    }
    const finalY = Math.max(DIE_HALF, Math.min(1.6, item.body.position.y));
    const q = {
      x: item.body.quaternion.x,
      y: item.body.quaternion.y,
      z: item.body.quaternion.z,
      w: item.body.quaternion.w
    };
    const face = readTopFace(q);
    const isBumped = Boolean(strikeImpact && !item.isNew && item.prevFace !== null && face !== item.prevFace);
    if (isBumped) {
      bumpedEvents.push({
        id: item.id,
        prevFace: item.prevFace,
        nextFace: face
      });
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
    };
  });

  // Match client visual duration closely with safety padding
  const settleMs = Math.max(1050, Math.min(2650, Math.round(stepsRun * FIXED_DT * 1000) + 160));

  return {
    launchStates,
    existingPoses,
    settledDice,
    bumpedEvents,
    settleMs
  };
}
