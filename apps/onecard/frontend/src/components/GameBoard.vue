<template>
  <div v-if="gameState" class="flex-1 flex flex-col w-full max-w-6xl mx-auto gap-6">
    <!-- Status Bar -->
    <div class="surface-card px-5 py-3.5 flex flex-wrap justify-between items-center gap-3">
      <div class="flex items-center gap-4">
        <span class="font-mono-num text-xs font-semibold text-[var(--text-secondary)]">
          ROOM {{ gameState.roomId }}
        </span>
        <span class="text-xs font-semibold text-[var(--accent)]" v-if="gameState.status === 'waiting'">
          대기 중 · 플레이어 입장 기다리는 중
        </span>
        <span class="text-xs font-semibold text-[var(--success)]" v-else-if="gameState.status === 'playing'">
          게임 진행 중
        </span>
      </div>

      <div v-if="gameState.status === 'waiting' && isHost">
        <button
          type="button"
          @click="startGame(gameState.roomId)"
          class="h-10 px-5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl font-semibold text-sm cursor-pointer transition-colors"
        >
          게임 시작하기
        </button>
      </div>
    </div>

    <!-- Opponents Area -->
    <div class="flex justify-center flex-wrap gap-2 sm:gap-4 min-h-[82px] sm:min-h-[104px]">
      <div
        v-for="p in opponents"
        :key="p.id"
        class="flex flex-col items-center gap-1 px-3.5 py-2.5 sm:px-5 sm:py-3.5 rounded-2xl border bg-[var(--bg-elevated)] transition-all min-w-[88px] sm:min-w-[116px]"
        :class="isPlayerTurn(p.id) ? 'border-[var(--accent)] shadow-[0_0_0_2px_var(--accent-soft)]' : 'border-[var(--border-hairline)] opacity-75'"
      >
        <div class="relative">
          <div
            class="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center font-display font-bold text-sm sm:text-lg border-2"
            :class="isPlayerTurn(p.id) ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-primary)]'"
          >
            {{ p.name.charAt(0).toUpperCase() }}
          </div>
          <span
            v-if="p.hand.length === 1"
            class="absolute -top-1.5 -right-2 bg-[var(--joycon-coral)] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md"
          >
            1장
          </span>
        </div>
        <span class="font-semibold text-xs text-[var(--text-primary)] truncate max-w-[76px] sm:max-w-none">{{ p.name }}</span>
        <span class="font-mono-num text-[11px] text-[var(--text-muted)]">{{ p.hand.length }}장</span>
      </div>
    </div>

    <!-- Center Switch Table -->
    <div class="switch-console-frame flex-1">
      <div class="joycon-rail joycon-left" aria-hidden="true"></div>
      <div class="p-4 sm:p-10 flex flex-col items-center justify-center relative min-h-[210px] sm:min-h-[260px]">
        <div
          v-if="gameState.lastMessage"
          class="mb-4 sm:mb-6 text-center px-3.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] font-semibold text-xs sm:text-sm text-[var(--text-primary)]"
        >
          {{ gameState.lastMessage }}
        </div>

        <div class="flex items-center gap-6 sm:gap-16">
          <!-- Deck to Draw -->
          <div class="relative cursor-pointer hover:-translate-y-1.5 transition-transform" @click="handleDraw">
            <PlayingCard :is-back="true" />
            <div class="absolute -top-3 -right-3 w-8 h-8 bg-[var(--bg-elevated)] rounded-full flex items-center justify-center font-mono-num text-xs font-bold text-[var(--text-primary)] border border-[var(--border-strong)] shadow-sm">
              {{ gameState.deck.length }}
            </div>
            <div v-if="gameState.attackStack > 0" class="absolute -bottom-7 w-full text-center font-mono-num text-xs text-[var(--danger)] font-bold whitespace-nowrap">
              공격 +{{ gameState.attackStack }}장
            </div>
          </div>

          <!-- Discard Pile -->
          <div class="relative">
            <PlayingCard v-if="topCard" :card="topCard" />
            <div v-else class="w-24 h-36 border-2 border-dashed border-[var(--border-strong)] rounded-xl flex items-center justify-center text-[var(--text-muted)] text-xs font-semibold">
              Empty
            </div>

            <div class="mt-3 text-center">
              <span v-if="gameState.currentSuit" class="text-xs font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                현재 무늬:
                <span class="text-base" :class="['H','D'].includes(gameState.currentSuit) ? 'text-rose-500' : 'text-[var(--text-primary)]'">
                  {{ getSuitIcon(gameState.currentSuit) }}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
      <div class="joycon-rail joycon-right" aria-hidden="true"></div>
    </div>

    <!-- Player Hand Area -->
    <div class="surface-card p-5 sm:p-6 relative">
      <div class="flex items-center justify-between mb-4">
        <span
          class="font-display font-bold text-sm"
          :class="isMyTurn ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'"
        >
          {{ isMyTurn ? '내 차례입니다 · 낼 카드를 선택하거나 덱에서 뽑으세요' : '상대방의 차례를 기다리는 중...' }}
        </span>
        <span class="font-mono-num text-xs text-[var(--text-muted)]">보유 카드 {{ myPlayer?.hand.length || 0 }}장</span>
      </div>

      <!-- Suit Picker Popover -->
      <div
        v-if="showSuitPicker"
        class="mb-4 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--accent)] flex items-center justify-center gap-4"
      >
        <span class="text-xs font-semibold text-[var(--text-secondary)]">변경할 무늬 선택:</span>
        <button type="button" @click="selectSuit('S')" class="text-2xl hover:scale-125 transition-transform text-[var(--text-primary)] cursor-pointer">♠</button>
        <button type="button" @click="selectSuit('C')" class="text-2xl hover:scale-125 transition-transform text-[var(--text-primary)] cursor-pointer">♣</button>
        <button type="button" @click="selectSuit('H')" class="text-2xl hover:scale-125 transition-transform text-rose-500 cursor-pointer">♥</button>
        <button type="button" @click="selectSuit('D')" class="text-2xl hover:scale-125 transition-transform text-rose-500 cursor-pointer">♦</button>
      </div>

      <div class="flex flex-nowrap overflow-x-auto sm:flex-wrap sm:overflow-visible justify-start sm:justify-center gap-2 sm:gap-2.5 min-h-[144px] pb-2 sm:pb-0 snap-x">
        <TransitionGroup name="hand">
          <PlayingCard
            v-for="card in myPlayer?.hand"
            :key="card.id"
            :card="card"
            :is-playable="isMyTurn && isValidPlay(card)"
            @play="handlePlay"
            class="hover:z-10 shrink-0 snap-center"
          />
        </TransitionGroup>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSocket } from '../composables/useSocket'
import type { Card, Suit } from '../composables/useSocket'
import PlayingCard from './PlayingCard.vue'

const { gameState, playerId, startGame, playCard, drawCard } = useSocket()

const myPlayer = computed(() => gameState.value?.players.find(p => p.id === playerId.value))
const opponents = computed(() => gameState.value?.players.filter(p => p.id !== playerId.value) || [])
const isHost = computed(() => gameState.value?.players[0]?.id === playerId.value)
const isMyTurn = computed(() => gameState.value?.players[gameState.value.currentPlayerIndex]?.id === playerId.value)
const topCard = computed(() => {
  const p = gameState.value?.discardPile
  return p && p.length > 0 ? p[p.length - 1] : null
})

const isPlayerTurn = (id: string) => {
  if (!gameState.value) return false
  return gameState.value.players[gameState.value.currentPlayerIndex]?.id === id
}

const showSuitPicker = ref(false)
const pendingCardId = ref('')

const getSuitIcon = (suit: string) => {
  switch (suit) {
    case 'S': return '♠'
    case 'H': return '♥'
    case 'D': return '♦'
    case 'C': return '♣'
    default: return ''
  }
}

const isValidPlay = (card: Card) => {
  if (!gameState.value || !topCard.value) return false
  const top = topCard.value

  if (gameState.value.attackStack > 0) {
    if (card.rank === '3' && top.rank === '2' && card.suit === top.suit) return true
    if (card.rank === '2' || card.rank === 'A' || card.suit === 'J') return true
    return false
  }

  if (card.suit === 'J') return true
  if (card.suit === gameState.value.currentSuit) return true
  if (card.rank === top.rank) return true
  return false
}

const handlePlay = (card: Card) => {
  if (!isMyTurn.value || !isValidPlay(card)) return

  if (card.rank === '7' || card.suit === 'J') {
    pendingCardId.value = card.id
    showSuitPicker.value = true
  } else {
    playCard(gameState.value!.roomId, card.id)
  }
}

const selectSuit = (suit: Suit) => {
  showSuitPicker.value = false
  if (pendingCardId.value) {
    playCard(gameState.value!.roomId, pendingCardId.value, suit)
    pendingCardId.value = ''
  }
}

const handleDraw = () => {
  if (isMyTurn.value) {
    drawCard(gameState.value!.roomId)
  }
}
</script>

<style scoped>
.hand-enter-active,
.hand-leave-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.hand-enter-from {
  opacity: 0;
  transform: translateY(36px) scale(0.86);
}
.hand-leave-to {
  opacity: 0;
  transform: translateY(-90px) scale(0.6);
}
</style>
