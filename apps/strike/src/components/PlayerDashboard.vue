<template>
  <div
    class="p-4 rounded-2xl transition-all duration-200 border bg-[var(--bg-elevated)] relative"
    :class="[
      isActive && !player.isEliminated
        ? 'border-[var(--accent)] shadow-[0_0_0_2px_var(--accent-soft)]'
        : 'border-[var(--border-hairline)]',
      player.isEliminated ? 'opacity-50' : ''
    ]"
  >
    <!-- Floating Emoji Bubble -->
    <Transition name="emoji-pop">
      <div
        v-if="latestEmoji"
        :key="latestEmoji.id"
        class="absolute -top-3 right-3 px-2 py-0.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-md text-lg pointer-events-none z-20"
      >
        {{ latestEmoji.emoji }}
      </div>
    </Transition>

    <div class="flex items-center justify-between gap-2 mb-2.5">
      <div class="flex items-center gap-2 min-w-0">
        <span
          class="w-2.5 h-2.5 rounded-full shrink-0"
          :style="{ backgroundColor: accentColor }"
        ></span>
        <h3 class="font-display font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
          {{ player.name }}
        </h3>
        <span v-if="isMe" class="text-[11px] font-semibold text-[var(--accent)] shrink-0">나</span>
        <span v-if="player.connected === false" class="text-[11px] font-medium text-[var(--danger)] shrink-0">
          재접속 대기
        </span>
      </div>

      <span v-if="player.isEliminated" class="font-mono-num text-xs font-bold text-[var(--danger)] shrink-0">
        탈락
      </span>
      <span v-else class="font-mono-num text-xs font-bold text-[var(--text-primary)] shrink-0">
        {{ player.diceCount }}개
      </span>
    </div>

    <!-- Remaining Dice Dots -->
    <div class="flex flex-wrap gap-1.5 min-h-[20px]">
      <div
        v-for="i in Math.min(player.diceCount, 14)"
        :key="i"
        class="w-4 h-4 rounded-[4px] bg-[var(--bg-input)] border border-[var(--border-strong)] shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] flex items-center justify-center"
      >
        <span class="w-1.5 h-1.5 rounded-full bg-[var(--text-primary)] opacity-80"></span>
      </div>
      <span
        v-if="player.diceCount > 14"
        class="font-mono-num text-[11px] font-semibold text-[var(--text-muted)] self-center ml-0.5"
      >
        +{{ player.diceCount - 14 }}
      </span>
      <span v-if="player.diceCount === 0 && !player.isEliminated" class="text-[11px] text-[var(--text-muted)]">
        투기장 승부 중
      </span>
    </div>

    <!-- Turn Actions (Desktop card controls — only for controllable player) -->
    <div v-if="canControl" class="flex flex-col gap-2 pt-3.5 mt-3 border-t border-[var(--border-hairline)]">
      <button
        type="button"
        @click="$emit('roll')"
        :disabled="isBusy"
        class="w-full h-11 px-4 rounded-xl font-semibold text-sm text-white transition-transform active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
        :class="isAllIn ? 'bg-[var(--joycon-coral)] hover:opacity-90' : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'"
      >
        <span v-if="gameState.turnState === 'rolling'">주사위 던지는 중...</span>
        <span v-else-if="gameState.turnState === 'resolving'">결과 판정 중...</span>
        <span v-else-if="isAllIn">ALL IN! {{ player.diceCount }}개 모두 던지기</span>
        <span v-else-if="gameState.turnState === 'can_pass_or_roll'">주사위 1개 더 던지기</span>
        <span v-else>주사위 1개 던지기</span>
      </button>

      <button
        v-if="gameState.turnState === 'can_pass_or_roll'"
        type="button"
        @click="$emit('pass')"
        class="w-full h-10 px-4 rounded-xl font-semibold text-xs text-[var(--text-primary)] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] cursor-pointer transition-colors whitespace-nowrap"
      >
        턴 넘기기 (안전하게 멈추기)
      </button>

      <p v-if="isAllIn && gameState.turnState === 'can_pass_or_roll'" class="text-[11px] text-[var(--danger)] text-center font-medium">
        투기장이 비었습니다! 계속 던지면 올인됩니다.
      </p>
      <p v-else-if="gameState.turnState === 'waiting_to_roll'" class="text-[11px] text-[var(--text-muted)] text-center">
        턴 시작 시 최소 1개 주사위를 굴려야 합니다.
      </p>
      <p v-else-if="gameState.turnState === 'can_pass_or_roll'" class="text-[11px] text-[var(--accent)] text-center font-medium">
        일치하는 숫자가 없습니다. 멈추거나 1개 더 던지세요.
      </p>
    </div>

    <div
      v-else-if="isActive && !player.isEliminated"
      class="pt-2.5 mt-2.5 border-t border-[var(--border-hairline)] text-xs font-medium text-[var(--accent)]"
    >
      현재 턴 진행 중...
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Player, GameState, EmojiBubble } from '../composables/useGame'

const PLAYER_COLORS = ['#0071e3', '#ff3b30', '#10b981', '#f59e0b', '#8b5cf6']

const props = defineProps<{
  player: Player
  playerIndex: number
  isActive: boolean
  isMe: boolean
  isAllIn: boolean
  canControl: boolean
  gameState: GameState
  latestEmoji?: EmojiBubble
}>()

defineEmits(['roll', 'pass'])

const accentColor = computed(() => PLAYER_COLORS[props.playerIndex % PLAYER_COLORS.length])
const isBusy = computed(() => props.gameState.turnState === 'rolling' || props.gameState.turnState === 'resolving')
</script>

<style scoped>
.emoji-pop-enter-active,
.emoji-pop-leave-active {
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease;
}
.emoji-pop-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.6);
}
.emoji-pop-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.8);
}
</style>
