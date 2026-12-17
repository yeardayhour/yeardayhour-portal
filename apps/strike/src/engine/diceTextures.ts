import * as THREE from 'three'
import type { DieFace } from '../composables/useGame'

const PIP_MAP: Record<number, Array<[number, number]>> = {
  2: [
    [0.29, 0.29],
    [0.71, 0.71]
  ],
  3: [
    [0.27, 0.27],
    [0.5, 0.5],
    [0.73, 0.73]
  ],
  4: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.28, 0.72],
    [0.72, 0.72]
  ],
  5: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.5, 0.5],
    [0.27, 0.73],
    [0.73, 0.73]
  ],
  6: [
    [0.28, 0.24],
    [0.72, 0.24],
    [0.28, 0.5],
    [0.72, 0.5],
    [0.28, 0.76],
    [0.72, 0.76]
  ]
}

const PIP_COLORS: Record<number, string> = {
  2: '#1d1d1f',
  3: '#0071e3',
  4: '#059669',
  5: '#d97706',
  6: '#4f46e5'
}

export function createDieFaceTexture(face: DieFace, maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  const isX = face === 'X'

  // Crisp glossy ivory/acrylic base or crimson strike X base
  const grad = ctx.createRadialGradient(size * 0.38, size * 0.34, size * 0.08, size * 0.5, size * 0.5, size * 0.72)
  if (isX) {
    grad.addColorStop(0, '#fff5f5')
    grad.addColorStop(1, '#ffe4e6')
  } else {
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(1, '#eceef3')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // Subtle recessed inner bevel border
  ctx.strokeStyle = isX ? 'rgba(225, 29, 72, 0.22)' : 'rgba(15, 23, 42, 0.08)'
  ctx.lineWidth = 14
  ctx.strokeRect(24, 24, size - 48, size - 48)

  if (isX) {
    // Draw bold geometric crimson Strike X
    ctx.save()
    ctx.translate(size / 2, size / 2)

    // Subtle warning ring
    ctx.beginPath()
    ctx.arc(0, 0, size * 0.31, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(225, 29, 72, 0.16)'
    ctx.lineWidth = 10
    ctx.stroke()

    ctx.lineCap = 'round'
    ctx.strokeStyle = '#e11d48'
    ctx.lineWidth = 54
    const arm = size * 0.22

    ctx.shadowColor = 'rgba(225, 29, 72, 0.25)'
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 6

    ctx.beginPath()
    ctx.moveTo(-arm, -arm)
    ctx.lineTo(arm, arm)
    ctx.moveTo(arm, -arm)
    ctx.lineTo(-arm, arm)
    ctx.stroke()

    ctx.restore()
  } else {
    const pips = PIP_MAP[face] || []
    const color = PIP_COLORS[face] || '#1d1d1f'
    const pipRadius = face === 6 ? 37 : 42

    for (const [nx, ny] of pips) {
      const cx = nx * size
      const cy = ny * size

      // Recessed pip shadow rim
      ctx.beginPath()
      ctx.arc(cx, cy + 3, pipRadius + 2, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
      ctx.fill()

      const pipGrad = ctx.createRadialGradient(
        cx - pipRadius * 0.25,
        cy - pipRadius * 0.25,
        pipRadius * 0.1,
        cx,
        cy,
        pipRadius
      )
      pipGrad.addColorStop(0, color)
      pipGrad.addColorStop(1, '#0b0d12')

      ctx.beginPath()
      ctx.arc(cx, cy, pipRadius, 0, Math.PI * 2)
      ctx.fillStyle = pipGrad
      ctx.fill()
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = maxAnisotropy
  tex.needsUpdate = true
  return tex
}

export function createArenaFeltTexture(isDark: boolean, maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const cx = size / 2
  const cy = size / 2

  // Deep felt radial gradient
  const grad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.5)
  if (isDark) {
    grad.addColorStop(0, '#134e4a')
    grad.addColorStop(0.55, '#0f2f34')
    grad.addColorStop(1, '#0b151e')
  } else {
    grad.addColorStop(0, '#146c53')
    grad.addColorStop(0.58, '#0e473a')
    grad.addColorStop(1, '#0a2b25')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // Subtle woven felt micro-grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)'
  for (let i = 0; i < 4800; i++) {
    const x = ((i * 73) % 997) / 997 * size
    const y = ((i * 197) % 991) / 991 * size
    ctx.fillRect(x, y, 2, 2)
  }

  // Concentric Strike zone rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2)
  ctx.stroke()

  ctx.setLineDash([12, 14])
  ctx.strokeStyle = 'rgba(255, 214, 102, 0.28)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.19, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // Center emblem crosshairs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)'
  ctx.lineWidth = 2
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(angle) * size * 0.21, cy + Math.sin(angle) * size * 0.21)
    ctx.lineTo(cx + Math.cos(angle) * size * 0.33, cy + Math.sin(angle) * size * 0.33)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = maxAnisotropy
  tex.needsUpdate = true
  return tex
}
