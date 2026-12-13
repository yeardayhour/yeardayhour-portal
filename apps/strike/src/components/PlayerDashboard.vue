<template>
  <div
    class="p-4 rounded-2xl transition-all duration-200 border bg-[var(--bg-elevated)]"
    :class="[
      isActive && !player.isEliminated
        ? 'border-[var(--accent)] shadow-[0_0_0_2px_var(--accent-soft)]'
        : 'border-[var(--border-hairline)] opacity-75'
    ]"
  >
    <div class="flex items-center justify-between mb-3">
      <h3 class="font-display font-bold text-base flex items-center gap-2 text-[var(--text-primary)]">
        <span
          class="w-2.5 h-2.5 rounded-full"
          :class="isActive && !player.isEliminated ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'"
        ></span>
        <span>{{ player.name }}</span>
      </h3>

      <span v-if="player.isEliminated" class="font-mono-num text-[11px] font-bold text-[var(--danger)]">
        탈락
      </span>
      <span v-else class="font-mono-num text-xs font-bold text-[var(--accent)]">
        {{ player.diceCount }} Dice
      </span>
    </div>

    <div class="flex flex-wrap gap-1.5 mb-3.5 min-h-[26px]">
      <div
        v-for="i in player.diceCount"
        :key="i"
        class="w-6 h-6 rounded-md bg-[var(--bg-input)] border border-[var(--border-hairline)] flex items-center justify-center text-[11px]"
      >
        🎲
      </div>
    </div>

    <div v-if="isActive && !player.isEliminated" class="flex flex-col gap-2 pt-1">
      <button
        type="button"
        @click="$emit('roll')"
        :disabled="gameState.turnState === 'evaluating'"
        class="w-full h-11 px-4 rounded-xl font-semibold text-xs sm:text-sm text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        :class="isAllIn ? 'bg-[var(--joycon-coral)]' : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'"
      >
        <span v-if="isAllIn">ALL IN! 모든 주사위 던지기</span>
        <span v-else-if="gameState.turnState === 'can_pass_or_roll'">주사위 1개 추가로 던지기</span>
        <span v-else-if="gameState.turnState === 'evaluating'">판정 중...</span>
        <span v-else>주사위 1개 던지기</span>
      </button>

      <button
        v-if="gameState.turnState === 'can_pass_or_roll'"
        type="button"
        @click="$emit('pass')"
        class="w-full h-10 px-4 rounded-xl font-semibold text-xs text-[var(--text-primary)] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
      >
        턴 넘기기 (Pass)
      </button>

      <p v-if="gameState.turnState === 'waiting_to_roll'" class="text-[11px] text-[var(--text-muted)] text-center">
        턴 시작 시 최소 1개 주사위를 굴려야 합니다.
      </p>
      <p v-else-if="gameState.turnState === 'can_pass_or_roll'" class="text-[11px] text-[var(--accent)] text-center font-medium">
        일치하는 숫자가 없습니다. 턴을 넘기거나 1개 더 굴릴 수 있습니다.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Player, GameState } from '../composables/useGame'

defineProps<{
  player: Player
  isActive: boolean
  isAllIn: boolean
  gameState: GameState
}>()

defineEmits(['roll', 'pass'])
</script>
