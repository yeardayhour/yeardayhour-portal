<template>
  <div
    class="die-3d-scene"
    :style="{
      '--die-size': `${size}px`,
      width: `${size}px`,
      height: `${size}px`
    }"
    :class="{
      'is-matched': isMatched,
      'is-destroyed': isDestroyed,
      'is-bumped': isBumped && !isRolling
    }"
  >
    <div v-if="isBumped && !isRolling" class="impact-ring" aria-hidden="true"></div>
    <div
      class="die-3d-cube"
      :class="{
        'animate-roll-3d': isRolling,
        'animate-bump-3d': isBumped && !isRolling
      }"
      :style="cubeTransformStyle"
    >
      <!-- Face 1: X (Crimson Cross) -->
      <div class="cube-face face-1">
        <div class="face-x-mark">✕</div>
      </div>

      <!-- Face 2: 2 Dots -->
      <div class="cube-face face-2">
        <span class="dot top-left"></span>
        <span class="dot bottom-right"></span>
      </div>

      <!-- Face 3: 3 Dots -->
      <div class="cube-face face-3">
        <span class="dot top-left"></span>
        <span class="dot center"></span>
        <span class="dot bottom-right"></span>
      </div>

      <!-- Face 4: 4 Dots -->
      <div class="cube-face face-4">
        <span class="dot top-left"></span>
        <span class="dot top-right"></span>
        <span class="dot bottom-left"></span>
        <span class="dot bottom-right"></span>
      </div>

      <!-- Face 5: 5 Dots -->
      <div class="cube-face face-5">
        <span class="dot top-left"></span>
        <span class="dot top-right"></span>
        <span class="dot center"></span>
        <span class="dot bottom-left"></span>
        <span class="dot bottom-right"></span>
      </div>

      <!-- Face 6: 6 Dots -->
      <div class="cube-face face-6">
        <span class="dot top-left"></span>
        <span class="dot top-right"></span>
        <span class="dot mid-left"></span>
        <span class="dot mid-right"></span>
        <span class="dot bottom-left"></span>
        <span class="dot bottom-right"></span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { DieFace } from '../composables/useGame'

const props = withDefaults(
  defineProps<{
    face: DieFace
    size?: number
    isRolling?: boolean
    isBumped?: boolean
    isMatched?: boolean
    isDestroyed?: boolean
    rotationOffset?: { x: number; y: number; z?: number }
  }>(),
  {
    size: 58,
    isRolling: false,
    isBumped: false,
    isMatched: false,
    isDestroyed: false,
    rotationOffset: () => ({ x: 0, y: 0, z: 0 })
  }
)

const cubeTransformStyle = computed(() => {
  if (props.isRolling) return {}

  const halfSize = props.size / 2
  let rx = 0
  let ry = 0

  switch (props.face) {
    case 'X':
      rx = 0
      ry = 0
      break
    case 2:
      rx = 0
      ry = -90
      break
    case 3:
      rx = 0
      ry = 90
      break
    case 4:
      rx = -90
      ry = 0
      break
    case 5:
      rx = 90
      ry = 0
      break
    case 6:
      rx = 0
      ry = 180
      break
  }

  rx += props.rotationOffset.x
  ry += props.rotationOffset.y
  const rz = props.rotationOffset.z ?? 0

  return {
    transform: `translateZ(-${halfSize}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`
  }
})
</script>

<style scoped>
.die-3d-scene {
  --die-size: 58px;
  perspective: 680px;
  position: relative;
  display: inline-block;
  user-select: none;
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform;
}

.impact-ring {
  position: absolute;
  inset: -10px;
  border-radius: 999px;
  border: 2px solid #f59e0b;
  pointer-events: none;
  animation: impactWave 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

@keyframes impactWave {
  0% {
    opacity: 0.95;
    transform: scale(0.55);
  }
  100% {
    opacity: 0;
    transform: scale(1.65);
  }
}

.die-3d-scene.is-matched {
  animation: pulseGold 0.45s infinite alternate ease-in-out;
  transform: scale(1.16) translateY(-4px);
  z-index: 20;
}

.die-3d-scene.is-destroyed {
  animation: vaporize 0.65s cubic-bezier(0.4, 0, 0.2, 1) forwards;
  z-index: 15;
}

@keyframes pulseGold {
  0% {
    filter: drop-shadow(0 0 8px rgba(245, 158, 11, 0.7));
  }
  100% {
    filter: drop-shadow(0 0 22px rgba(251, 191, 36, 1));
  }
}

@keyframes vaporize {
  0% {
    opacity: 1;
    transform: scale(1) rotate(0deg);
    filter: drop-shadow(0 0 14px rgba(239, 68, 68, 0.95));
  }
  40% {
    opacity: 0.9;
    transform: scale(1.24) rotate(14deg);
    filter: drop-shadow(0 0 22px rgba(239, 68, 68, 1));
  }
  100% {
    opacity: 0;
    transform: scale(0.15) rotate(65deg);
    filter: blur(4px);
  }
}

.die-3d-cube {
  width: 100%;
  height: 100%;
  position: relative;
  transform-style: preserve-3d;
  transition: transform 0.65s cubic-bezier(0.16, 1, 0.3, 1);
  will-change: transform;
}

.animate-roll-3d {
  animation: roll3DAnimation 0.78s cubic-bezier(0.22, 0.88, 0.32, 1) infinite;
}

.animate-bump-3d {
  animation: bumpHop 0.45s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes roll3DAnimation {
  0% {
    transform: translateZ(-24px) rotateX(0deg) rotateY(0deg) rotateZ(0deg) translateY(-28px);
  }
  30% {
    transform: translateZ(-24px) rotateX(260deg) rotateY(190deg) rotateZ(80deg) translateY(4px);
  }
  65% {
    transform: translateZ(-24px) rotateX(520deg) rotateY(390deg) rotateZ(200deg) translateY(-14px);
  }
  100% {
    transform: translateZ(-24px) rotateX(720deg) rotateY(540deg) rotateZ(360deg) translateY(0);
  }
}

@keyframes bumpHop {
  0% {
    filter: brightness(1.15);
  }
  35% {
    filter: brightness(1.3);
  }
  100% {
    filter: brightness(1);
  }
}

.cube-face {
  position: absolute;
  width: 100%;
  height: 100%;
  background: linear-gradient(155deg, #ffffff 0%, #f1f5f9 65%, #e2e8f0 100%);
  border: 1.5px solid #cbd5e1;
  border-radius: calc(var(--die-size) * 0.21);
  box-shadow:
    inset 0 1px 3px rgba(255, 255, 255, 0.9),
    inset 0 -3px 6px rgba(15, 23, 42, 0.12),
    0 6px 14px rgba(0, 0, 0, 0.28);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  padding: calc(var(--die-size) * 0.13);
  box-sizing: border-box;
  backface-visibility: hidden;
}

.face-1 {
  transform: rotateY(0deg) translateZ(calc(var(--die-size) / 2));
  background: linear-gradient(155deg, #fff5f5 0%, #fee2e2 100%);
  border-color: #f87171;
}
.face-2 {
  transform: rotateY(90deg) translateZ(calc(var(--die-size) / 2));
}
.face-3 {
  transform: rotateY(-90deg) translateZ(calc(var(--die-size) / 2));
}
.face-4 {
  transform: rotateX(90deg) translateZ(calc(var(--die-size) / 2));
}
.face-5 {
  transform: rotateX(-90deg) translateZ(calc(var(--die-size) / 2));
}
.face-6 {
  transform: rotateY(180deg) translateZ(calc(var(--die-size) / 2));
}

.face-x-mark {
  grid-column: 1 / span 3;
  grid-row: 1 / span 3;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #dc2626;
  font-size: calc(var(--die-size) * 0.56);
  font-weight: 800;
  line-height: 1;
}

.dot {
  width: calc(var(--die-size) * 0.175);
  height: calc(var(--die-size) * 0.175);
  background: radial-gradient(circle at 32% 32%, #334155 0%, #0f172a 85%);
  border-radius: 50%;
  justify-self: center;
  align-self: center;
  box-shadow: inset 0 1px 1.5px rgba(255, 255, 255, 0.25);
}

.top-left {
  grid-column: 1;
  grid-row: 1;
}
.top-right {
  grid-column: 3;
  grid-row: 1;
}
.mid-left {
  grid-column: 1;
  grid-row: 2;
}
.center {
  grid-column: 2;
  grid-row: 2;
}
.mid-right {
  grid-column: 3;
  grid-row: 2;
}
.bottom-left {
  grid-column: 1;
  grid-row: 3;
}
.bottom-right {
  grid-column: 3;
  grid-row: 3;
}

@media (prefers-reduced-motion: reduce) {
  .animate-roll-3d,
  .die-3d-scene.is-matched,
  .die-3d-scene.is-destroyed,
  .impact-ring {
    animation: none !important;
  }
  .die-3d-cube {
    transition: none !important;
  }
}
</style>
