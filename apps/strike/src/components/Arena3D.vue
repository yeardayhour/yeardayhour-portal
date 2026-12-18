<template>
  <div class="w-full max-w-[560px] mx-auto flex flex-col items-center gap-2.5">
    <!-- Main 3D WebGL Arena Stage (Zero backdrop-filter over canvas) -->
    <div
      class="arena-stage relative w-full aspect-[5/4] sm:aspect-[4/3] max-h-[46dvh] sm:max-h-[490px] rounded-3xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)]"
    >
      <!-- WebGL Mount Container -->
      <div
        v-if="!webglFailed"
        ref="canvasContainer"
        class="w-full h-full cursor-crosshair"
        aria-label="Strike 3D 실시간 물리 주사위 투기장"
      ></div>

      <!-- Software/Missing WebGL Graceful Fallback -->
      <div
        v-else
        class="w-full h-full flex flex-wrap items-center justify-center gap-3 p-6 bg-slate-900 text-white"
      >
        <div
          v-for="die in dice"
          :key="die.id"
          class="w-14 h-14 rounded-2xl flex items-center justify-center font-display font-extrabold text-xl border-2 shadow"
          :class="die.face === 'X' ? 'bg-rose-500 text-white border-rose-300' : 'bg-white text-slate-900 border-slate-200'"
        >
          {{ die.face }}
        </div>
      </div>

      <!-- Empty Arena Center Prompt (pointer-events-none, no backdrop-filter) -->
      <div
        v-if="dice.length === 0 && !isRolling"
        class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6"
      >
        <p class="font-mono-num text-[11px] font-semibold tracking-widest uppercase text-slate-300/80 mb-1">
          ARENA EMPTY
        </p>
        <div class="font-display text-rose-400 font-extrabold text-3xl sm:text-4xl tracking-tight drop-shadow">
          ALL IN
        </div>
        <p class="text-slate-200/90 text-xs sm:text-sm mt-1">
          {{ canAim ? '원하는 위치를 탭해 조준한 뒤 투척하세요' : '남은 주사위를 모두 던져야 합니다' }}
        </p>
      </div>

      <!-- Floating Match / Destroy Callout (no backdrop-blur over canvas) -->
      <Transition name="float-score">
        <div
          v-if="floatingMsg"
          class="font-display absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none font-extrabold text-lg sm:text-2xl tracking-tight px-3.5 py-1 rounded-xl bg-slate-950/90 border border-amber-400/50 text-amber-300 shadow-lg whitespace-nowrap"
        >
          {{ floatingMsg }}
        </div>
      </Transition>

      <!-- Live Physics Collision / Flip Telemetry Badge -->
      <Transition name="float-score">
        <div
          v-if="liveFlipBanner && !floatingMsg"
          class="font-mono-num absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none font-bold text-xs sm:text-sm px-3 py-1 rounded-lg bg-slate-950/90 border border-sky-400/50 text-sky-300 shadow whitespace-nowrap"
        >
          {{ liveFlipBanner }}
        </div>
      </Transition>

      <!-- Top-left Aim Hint when it's player's turn -->
      <div
        v-if="canAim && !isRolling"
        class="absolute top-2.5 left-3.5 z-10 pointer-events-none text-[11px] font-semibold text-white/85 drop-shadow"
      >
        {{ dice.length > 0 ? '터치·드래그로 조준 · 두 번 탭하면 투척' : '중앙 또는 원하는 곳 조준 후 투척' }}
      </div>

      <!-- Live Dice Face Strip at bottom edge (unboxed opaque badges) -->
      <div
        v-if="displayFaces.length > 0"
        class="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/85 border border-white/10 max-w-[92%] overflow-hidden"
      >
        <span
          v-for="item in displayFaces"
          :key="item.id"
          class="w-6 h-6 rounded-md font-mono-num text-xs font-extrabold flex items-center justify-center shrink-0 transition-transform"
          :class="
            item.face === 'X'
              ? 'bg-rose-600 text-white'
              : matchedFaces.includes(item.face)
                ? 'bg-amber-400 text-slate-950 scale-110'
                : item.isBumped
                  ? 'bg-sky-400 text-slate-950 scale-105'
                  : 'bg-white/95 text-slate-900'
          "
        >
          {{ item.face === 'X' ? '✕' : item.face }}
        </span>
      </div>
    </div>

    <!-- Below-Canvas Throw Calibration Console (Apple/Emil Kowalski Craft) -->
    <div
      v-if="canAim && !isRolling"
      class="w-full surface-card px-3.5 py-3 space-y-2.5"
    >
      <!-- Aim Lock & Center Reset Row -->
      <div class="flex items-center justify-between gap-2 text-xs">
        <div class="flex items-center gap-2 min-w-0">
          <span
            class="w-2 h-2 rounded-full shrink-0 transition-colors"
            :class="
              lockedFace !== null
                ? 'bg-amber-400'
                : aimPower >= 0.78
                  ? 'bg-[var(--joycon-coral)]'
                  : 'bg-[var(--accent)]'
            "
          ></span>
          <span class="font-semibold text-[var(--text-primary)] truncate">
            <template v-if="lockedFace !== null">
              [{{ lockedFace === 'X' ? '✕' : lockedFace }}] 주사위 직접 타격 조준
            </template>
            <template v-else-if="isCentered">
              중앙 (0, 0) 조준
            </template>
            <template v-else>
              지정 위치 조준
            </template>
          </span>

          <button
            v-if="!isCentered"
            type="button"
            @click="resetToCenter"
            class="pressable px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[11px] font-semibold text-[var(--accent)] cursor-pointer shrink-0"
          >
            중앙으로
          </button>
        </div>

        <div class="flex items-center gap-1.5 font-mono-num text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
          <span>{{ displayFaces.length }}개</span>
          <template v-if="distinctNumberCount > 0">
            <span aria-hidden="true">·</span>
            <span class="text-[var(--accent)]">{{ Math.round((distinctNumberCount / 6) * 100) }}%</span>
          </template>
        </div>
      </div>

      <!-- Segmented Power Presets with Smooth Spring Pill + Precision Slider -->
      <div class="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <!-- Sliding Segmented Control -->
        <div class="relative grid grid-cols-3 p-1 rounded-xl bg-[var(--bg-subtle)] sm:w-[216px] shrink-0">
          <div
            class="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[var(--bg-elevated)] shadow-sm pointer-events-none transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]"
            :style="{ transform: `translateX(${activePresetIndex * 100}%)` }"
            aria-hidden="true"
          ></div>
          <button
            v-for="preset in POWER_PRESETS"
            :key="preset.label"
            type="button"
            @click="selectPower(preset.value)"
            class="relative z-10 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            :class="activePresetLabel === preset.label ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'"
          >
            {{ preset.label }}
          </button>
        </div>

        <!-- Continuous Fine Power Slider -->
        <div class="flex-1 flex items-center gap-2.5 min-w-0">
          <input
            type="range"
            min="15"
            max="100"
            step="1"
            :value="powerPercent"
            @input="onSliderInput"
            aria-label="던지기 세기 조절"
            class="strike-power-slider flex-1"
            :style="{ background: sliderTrackGradient }"
          />
          <span
            class="font-mono-num text-xs font-bold w-10 text-right shrink-0 transition-colors"
            :class="
              aimPower >= 0.78
                ? 'text-[var(--joycon-coral)]'
                : aimPower < 0.42
                  ? 'text-[var(--joycon-blue)]'
                  : 'text-[var(--accent)]'
            "
          >
            {{ powerPercent }}%
          </span>
        </div>
      </div>
    </div>

    <!-- Unboxed Arena Probability Caption When Not Aiming -->
    <div
      v-else
      class="flex items-center justify-center gap-2 font-mono-num text-[11px] font-semibold text-[var(--text-muted)]"
    >
      <span>투기장 {{ displayFaces.length }}개</span>
      <template v-if="distinctNumberCount > 0">
        <span aria-hidden="true">·</span>
        <span class="text-[var(--accent)]">매칭 확률 {{ Math.round((distinctNumberCount / 6) * 100) }}%</span>
      </template>
      <template v-if="strikeImpact">
        <span aria-hidden="true">·</span>
        <span>실시간 3D 충돌 ON</span>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { StrikeArenaScene } from '../engine/StrikeArenaScene'
import { startLiveThrowSimulation, type ActiveThrowSimulation } from '../engine/physicsWorld'
import { useSound } from '../composables/useSound'
import type { ArenaDie, DieFace, ThrowAnimationPayload } from '../composables/useGame'

const POWER_PRESETS = [
  { label: '가볍게', value: 0.28 },
  { label: '보통', value: 0.68 },
  { label: '강타', value: 0.96 }
] as const

const props = withDefaults(
  defineProps<{
    dice: ArenaDie[]
    isRolling?: boolean
    canAim?: boolean
    isAllIn?: boolean
    strikeImpact?: boolean
    isDark?: boolean
    matchedFaces?: DieFace[]
    floatingMsg?: string
    throwAnimation?: ThrowAnimationPayload | null
    aimTargetX?: number
    aimTargetZ?: number
    aimPower?: number
    lockedFace?: DieFace | null
  }>(),
  {
    isRolling: false,
    canAim: false,
    isAllIn: false,
    strikeImpact: true,
    isDark: false,
    matchedFaces: () => [],
    floatingMsg: '',
    throwAnimation: null,
    aimTargetX: 0,
    aimTargetZ: 0,
    aimPower: 0.68,
    lockedFace: null
  }
)

const emit = defineEmits<{
  (e: 'throw-gesture', targetX: number, targetZ: number, power: number): void
  (e: 'aim-change', targetX: number, targetZ: number, power: number, lockedFace: DieFace | null): void
  (e: 'power-change', power: number): void
}>()

const sound = useSound()
const canvasContainer = ref<HTMLElement | null>(null)
const webglFailed = ref(false)
const liveFlipBanner = ref('')
const liveTrackedFaces = ref<Array<{ id: string; face: DieFace; isBumped: boolean }>>([])

let sceneInstance: StrikeArenaScene | null = null
let activeSim: ActiveThrowSimulation | null = null
let simRafId: number | null = null
let lastSimTs = 0
let flipBannerTimer: number | undefined

const powerPercent = computed(() => Math.round(props.aimPower * 100))
const isCentered = computed(() => Math.hypot(props.aimTargetX, props.aimTargetZ) <= 0.14)

const activePresetIndex = computed(() => {
  if (props.aimPower < 0.45) return 0
  if (props.aimPower < 0.82) return 1
  return 2
})
const activePresetLabel = computed(() => POWER_PRESETS[activePresetIndex.value].label)

const sliderTrackGradient = computed(() => {
  const pct = Math.max(0, Math.min(100, ((powerPercent.value - 15) / 85) * 100))
  const fill = props.aimPower >= 0.78 ? '#ff453a' : props.aimPower < 0.42 ? '#0095e8' : '#0071e3'
  const rest = props.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'
  return `linear-gradient(90deg, ${fill} 0%, ${fill} ${pct}%, ${rest} ${pct}%, ${rest} 100%)`
})

const selectPower = (val: number) => {
  sceneInstance?.setPower(val)
  emit('power-change', val)
}

const onSliderInput = (e: Event) => {
  const val = Number((e.target as HTMLInputElement).value) / 100
  sceneInstance?.setPower(val)
  emit('power-change', val)
}

const resetToCenter = () => {
  sceneInstance?.resetTargetToCenter()
}

const showFlipBanner = (msg: string) => {
  liveFlipBanner.value = msg
  if (flipBannerTimer) window.clearTimeout(flipBannerTimer)
  flipBannerTimer = window.setTimeout(() => {
    liveFlipBanner.value = ''
  }, 1400)
}

const stopActiveSimulation = (snapSettled?: ArenaDie[]) => {
  if (simRafId !== null) {
    cancelAnimationFrame(simRafId)
    simRafId = null
  }
  activeSim = null
  liveTrackedFaces.value = []
  if (sceneInstance) {
    sceneInstance.setSimulationActive(false)
    if (snapSettled) {
      sceneInstance.syncArenaDice(snapSettled, true)
    }
  }
}

const runThrowSimulation = (payload: ThrowAnimationPayload) => {
  if (!sceneInstance || webglFailed.value) return
  stopActiveSimulation()

  sceneInstance.setSimulationActive(true)
  liveTrackedFaces.value = [
    ...payload.existingPoses.map((p) => ({ id: p.id, face: p.prevFace, isBumped: false })),
    ...payload.launchStates.map((l) => ({ id: l.id, face: '?' as unknown as DieFace, isBumped: false }))
  ]

  let clackCooldown = 0
  activeSim = startLiveThrowSimulation({
    existingPoses: payload.existingPoses,
    launchStates: payload.launchStates,
    strikeImpact: payload.strikeImpact,
    onCollide: (impactSpeed, pos, isDieVsDie) => {
      sceneInstance?.triggerImpactWave(pos, impactSpeed / 5.2, isDieVsDie)
      const now = performance.now()
      if (now - clackCooldown > 42) {
        clackCooldown = now
        sound.playClack(impactSpeed, isDieVsDie)
      }
    },
    onFaceFlip: (_dieId, prevFace, nextFace, pos) => {
      const existingMatch = payload.existingPoses.find((ex) => ex.id === _dieId)
      if (existingMatch && prevFace !== nextFace) {
        showFlipBanner(`충돌 굴절! [${prevFace}] → [${nextFace}]`)
        sceneInstance?.triggerImpactWave(pos, 1.35, true)
      }
    }
  })

  lastSimTs = performance.now()
  const stepLoop = (now: number) => {
    if (!activeSim || !sceneInstance) return
    const dt = Math.min(0.05, Math.max(0.001, (now - lastSimTs) / 1000))
    lastSimTs = now

    const done = activeSim.step(dt)
    const tracked = activeSim.getTracked()

    sceneInstance.applyPhysicsFrame(
      tracked.map((t) => ({
        id: t.id,
        pos: { x: t.body.position.x, y: t.body.position.y, z: t.body.position.z },
        quat: {
          x: t.body.quaternion.x,
          y: t.body.quaternion.y,
          z: t.body.quaternion.z,
          w: t.body.quaternion.w
        },
        liveFace: t.currentLiveFace
      }))
    )

    liveTrackedFaces.value = tracked.map((t) => ({
      id: t.id,
      face: t.currentLiveFace,
      isBumped: Boolean(!t.isNew && t.prevFace !== null && t.currentLiveFace !== t.prevFace)
    }))

    if (done) {
      stopActiveSimulation(payload.settledDice)
      return
    }
    simRafId = requestAnimationFrame(stepLoop)
  }

  simRafId = requestAnimationFrame(stepLoop)
}

const displayFaces = computed(() => {
  if (liveTrackedFaces.value.length > 0) {
    return liveTrackedFaces.value
  }
  return props.dice.map((d) => ({
    id: d.id,
    face: d.face,
    isBumped: Boolean(d.isBumped)
  }))
})

const distinctNumberCount = computed(() => {
  return new Set(displayFaces.value.map((d) => d.face).filter((f) => f !== 'X')).size
})

onMounted(() => {
  if (!canvasContainer.value) {
    webglFailed.value = true
    return
  }
  try {
    sceneInstance = new StrikeArenaScene(canvasContainer.value, props.isDark, {
      onThrowGesture: (tx, tz, power) => {
        emit('throw-gesture', tx, tz, power)
      },
      onAimChange: (tx, tz, power, lockedFace) => {
        emit('aim-change', tx, tz, power, lockedFace)
      },
      onContextLost: () => {
        webglFailed.value = true
        stopActiveSimulation()
      }
    })
    sceneInstance.setAimState(
      props.canAim && !props.isRolling,
      props.isAllIn,
      props.aimTargetX,
      props.aimTargetZ,
      props.aimPower
    )
    sceneInstance.syncArenaDice(props.dice, true)
  } catch (_e) {
    webglFailed.value = true
  }
})

onUnmounted(() => {
  if (flipBannerTimer) window.clearTimeout(flipBannerTimer)
  stopActiveSimulation()
  sceneInstance?.dispose()
  sceneInstance = null
})

watch(
  () => props.isDark,
  (dark) => {
    sceneInstance?.setTheme(dark)
  }
)

watch(
  () => [props.canAim, props.isRolling, props.isAllIn] as const,
  ([canAim, isRolling, isAllIn]) => {
    sceneInstance?.setAimState(canAim && !isRolling, isAllIn, props.aimTargetX, props.aimTargetZ, props.aimPower)
  }
)

watch(
  () => props.aimPower,
  (power) => {
    sceneInstance?.setPower(power)
  }
)

watch(
  () => props.throwAnimation?.seq,
  (seq) => {
    if (seq && props.throwAnimation) {
      runThrowSimulation(props.throwAnimation)
    }
  }
)

watch(
  () => props.dice,
  (newDice) => {
    if (!sceneInstance || activeSim) return
    sceneInstance.syncArenaDice(newDice, false)
  },
  { deep: true }
)
</script>

<style scoped>
.arena-stage {
  background: radial-gradient(circle at 50% 35%, #1e293b 0%, #0f172a 75%, #070b14 100%);
}

.float-score-enter-active,
.float-score-leave-active {
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease;
}
.float-score-enter-from {
  opacity: 0;
  transform: translate(-50%, 10px) scale(0.9);
}
.float-score-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px) scale(1.04);
}
</style>
