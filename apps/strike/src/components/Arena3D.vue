<template>
  <div class="arena-3d-wrapper w-full max-w-[310px] sm:max-w-[420px] lg:max-w-[460px] aspect-square relative flex items-center justify-center mx-auto">
    <div
      class="arena-bowl relative w-full h-full rounded-full flex items-center justify-center overflow-hidden"
      :class="{ 'arena-impact-shake': isShaking }"
    >
      <!-- Concentric Pit Rings -->
      <div class="arena-felt absolute inset-[6%] rounded-full pointer-events-none"></div>
      <div class="arena-ring-inner absolute inset-[22%] rounded-full pointer-events-none"></div>

      <!-- Empty Arena Prompt -->
      <div v-if="dice.length === 0" class="relative z-10 text-center select-none px-6">
        <p class="font-mono-num text-[11px] font-semibold tracking-widest uppercase text-slate-400 mb-1">
          ARENA EMPTY
        </p>
        <div class="font-display text-rose-400 font-extrabold text-2xl sm:text-4xl tracking-tight">
          ALL IN
        </div>
        <p class="text-slate-300 text-xs sm:text-sm mt-1.5 leading-snug">
          남은 주사위를 모두 투기장에 던지세요
        </p>
      </div>

      <!-- Floating Result Callout -->
      <Transition name="float-score">
        <div
          v-if="floatingMsg"
          class="font-display absolute top-[14%] z-30 pointer-events-none font-extrabold text-xl sm:text-3xl tracking-tight px-3 py-1 rounded-xl bg-black/55 backdrop-blur-sm border border-amber-400/35 text-amber-300 shadow-lg"
        >
          {{ floatingMsg }}
        </div>
      </Transition>

      <!-- Arena Dice Grid -->
      <div class="arena-dice-container relative z-10 flex flex-wrap items-center justify-center gap-3 sm:gap-5 max-w-[82%] max-h-[78%] p-2">
        <TransitionGroup name="die-bounce">
          <Die3D
            v-for="item in diceWithOffset"
            :key="item.id"
            :face="item.face"
            :is-rolling="isRolling && item.isNew"
            :is-bumped="item.isBumped"
            :is-matched="item.isMatched || matchedFaces.includes(item.face)"
            :is-destroyed="item.isDestroyed"
            :rotation-offset="item.offset"
            :size="computedDieSize"
          />
        </TransitionGroup>
      </div>

      <!-- Subtle Arena Count Caption (Unboxed Metadata) -->
      <div
        v-if="dice.length > 0"
        class="absolute bottom-3.5 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 font-mono-num text-[11px] font-semibold text-slate-300/90 pointer-events-none whitespace-nowrap"
      >
        투기장 {{ dice.length }}개
        <span v-if="distinctNumberCount > 0" aria-hidden="true"> · </span>
        <span v-if="distinctNumberCount > 0">매칭 확률 {{ Math.round((distinctNumberCount / 6) * 100) }}%</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import Die3D from './Die3D.vue'
import type { ArenaDie, DieFace } from '../composables/useGame'

const props = withDefaults(
  defineProps<{
    dice: ArenaDie[]
    isRolling?: boolean
    matchedFaces?: DieFace[]
    floatingMsg?: string
  }>(),
  {
    isRolling: false,
    matchedFaces: () => [],
    floatingMsg: ''
  }
)

const isShaking = ref(false)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)

const onResize = () => {
  viewportWidth.value = window.innerWidth
}

onMounted(() => {
  window.addEventListener('resize', onResize, { passive: true })
})
onUnmounted(() => {
  window.removeEventListener('resize', onResize)
})

watch(
  () => props.dice.length,
  (newCount, oldCount) => {
    if (newCount > oldCount) {
      isShaking.value = true
      window.setTimeout(() => {
        isShaking.value = false
      }, 340)
    }
  }
)

watch(
  () => props.dice.some((d) => d.isBumped),
  (bumped) => {
    if (bumped) {
      isShaking.value = true
      window.setTimeout(() => {
        isShaking.value = false
      }, 360)
    }
  }
)

const computedDieSize = computed(() => {
  const isSmallScreen = viewportWidth.value < 640
  const count = props.dice.length
  if (isSmallScreen) {
    if (count >= 9) return 40
    if (count >= 6) return 46
    return 52
  }
  if (count >= 10) return 48
  if (count >= 6) return 56
  return 62
})

const distinctNumberCount = computed(() => {
  return new Set(props.dice.map((d) => d.face).filter((f) => f !== 'X')).size
})

function hashString(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

const diceWithOffset = computed(() => {
  return props.dice.map((die) => {
    const h = hashString(die.id)
    const rx = (h % 16) - 8
    const ry = ((h >> 4) % 16) - 8
    const rz = ((h >> 8) % 24) - 12
    return {
      ...die,
      offset: { x: rx, y: ry, z: rz }
    }
  })
})
</script>

<style scoped>
.arena-3d-wrapper {
  perspective: 1100px;
}

.arena-bowl {
  background: radial-gradient(circle at 50% 35%, #273244 0%, #141a24 68%, #0b0e14 100%);
  border: 8px solid #1e293b;
  box-shadow:
    inset 0 10px 32px rgba(0, 0, 0, 0.78),
    inset 0 -3px 12px rgba(255, 255, 255, 0.08),
    0 14px 32px rgba(15, 23, 42, 0.22);
}

[data-theme='dark'] .arena-bowl {
  border-color: #263144;
  box-shadow:
    inset 0 10px 36px rgba(0, 0, 0, 0.88),
    inset 0 -2px 10px rgba(255, 255, 255, 0.06),
    0 18px 40px rgba(0, 0, 0, 0.55);
}

.arena-felt {
  background: radial-gradient(circle at 50% 45%, rgba(15, 81, 50, 0.42) 0%, rgba(13, 42, 34, 0.55) 70%, rgba(11, 13, 18, 0.82) 100%);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.arena-ring-inner {
  border: 1px dashed rgba(255, 255, 255, 0.08);
}

.arena-impact-shake {
  animation: bowlShake 0.34s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}

@keyframes bowlShake {
  15%,
  85% {
    transform: translate3d(-2px, 1px, 0) rotate(-0.8deg);
  }
  30%,
  70% {
    transform: translate3d(3px, -1px, 0) rotate(0.9deg);
  }
  50% {
    transform: translate3d(-3px, 0, 0) rotate(-1deg);
  }
}

.die-bounce-enter-active {
  transition: transform 0.48s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease;
}
.die-bounce-leave-active {
  transition: transform 0.3s cubic-bezier(0.4, 0, 1, 1), opacity 0.25s ease;
}
.die-bounce-move {
  transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1);
}
.die-bounce-enter-from {
  opacity: 0;
  transform: translateY(-70px) scale(1.35) rotate(160deg);
}
.die-bounce-leave-to {
  opacity: 0;
  transform: scale(0.3) translateY(20px);
}

.float-score-enter-active,
.float-score-leave-active {
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease;
}
.float-score-enter-from {
  opacity: 0;
  transform: translateY(14px) scale(0.88);
}
.float-score-leave-to {
  opacity: 0;
  transform: translateY(-18px) scale(1.06);
}

@media (prefers-reduced-motion: reduce) {
  .arena-impact-shake {
    animation: none !important;
  }
  .die-bounce-enter-active,
  .die-bounce-leave-active,
  .die-bounce-move,
  .float-score-enter-active,
  .float-score-leave-active {
    transition: none !important;
  }
}
</style>
