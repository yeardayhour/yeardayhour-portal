<template>
  <div v-if="gameState" class="flex-1 flex flex-col w-full max-w-6xl mx-auto h-full p-4 gap-8">
    
    <!-- Top Bar -->
    <div class="flex justify-between items-center bg-slate-800 p-4 rounded-2xl shadow-lg border border-slate-700">
      <div class="flex items-center gap-4">
        <span class="px-3 py-1 bg-slate-900 rounded-lg text-slate-400 font-mono text-sm">Room: {{ gameState.roomId }}</span>
        <span class="px-3 py-1 bg-amber-900/30 text-amber-500 rounded-lg font-bold text-sm" v-if="gameState.status === 'waiting'">Waiting to start...</span>
        <span class="px-3 py-1 bg-green-900/30 text-green-500 rounded-lg font-bold text-sm" v-else-if="gameState.status === 'playing'">In Progress</span>
      </div>
      
      <div v-if="gameState.status === 'waiting' && isHost" class="flex gap-2">
        <button @click="startGame(gameState.roomId)" class="px-6 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold shadow-lg">Start Game</button>
      </div>
    </div>

    <!-- Opponents Area -->
    <div class="flex justify-center gap-8 min-h-[120px]">
      <div 
        v-for="p in opponents" 
        :key="p.id"
        class="flex flex-col items-center gap-2 p-4 rounded-2xl transition-all"
        :class="isPlayerTurn(p.id) ? 'bg-slate-800 ring-2 ring-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.3)]' : 'opacity-70'"
      >
        <div class="relative">
          <div class="w-16 h-16 rounded-full bg-slate-700 flex items-center justify-center font-bold text-2xl border-4" :class="isPlayerTurn(p.id) ? 'border-amber-500' : 'border-slate-600'">
            {{ p.name.charAt(0).toUpperCase() }}
          </div>
          <div v-if="p.hand.length === 1" class="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-black px-2 py-1 rounded-full animate-bounce">
            ONE CARD
          </div>
        </div>
        <span class="font-bold text-sm">{{ p.name }}</span>
        <span class="text-xs text-slate-400 font-mono">{{ p.hand.length }} cards</span>
      </div>
    </div>

    <!-- Center Arena -->
    <div class="flex-1 flex flex-col items-center justify-center relative">
      <div v-if="gameState.lastMessage" class="absolute top-0 text-center px-6 py-2 bg-slate-800/80 rounded-full font-bold text-amber-300 animate-pulse border border-amber-900/50 backdrop-blur-sm z-50">
        {{ gameState.lastMessage }}
      </div>

      <div class="flex items-center gap-16 mt-8">
        <!-- Deck to Draw -->
        <div class="relative cursor-pointer hover:-translate-y-2 transition-transform" @click="handleDraw">
          <PlayingCard :is-back="true" />
          <div class="absolute -top-4 -right-4 w-8 h-8 bg-slate-800 rounded-full flex items-center justify-center text-xs font-bold text-slate-400 border border-slate-600">
            {{ gameState.deck.length }}
          </div>
          <div v-if="gameState.attackStack > 0" class="absolute -bottom-6 w-full text-center text-red-500 font-black animate-pulse whitespace-nowrap">
            DRAW {{ gameState.attackStack }}
          </div>
        </div>

        <!-- Discard Pile -->
        <div class="relative">
          <PlayingCard 
            v-if="topCard"
            :card="topCard" 
          />
          <div v-else class="w-24 h-36 border-2 border-dashed border-slate-600 rounded-xl flex items-center justify-center text-slate-500 text-sm font-bold">
            Empty
          </div>

          <!-- Current Suit Indicator (if 7 changed it) -->
          <div class="absolute -bottom-8 w-full text-center">
            <span v-if="gameState.currentSuit" class="px-3 py-1 bg-slate-800 rounded-full text-sm font-bold shadow-md inline-flex items-center gap-2">
              Suit: 
              <span :class="['H','D'].includes(gameState.currentSuit) ? 'text-red-500' : 'text-slate-300'">
                {{ getSuitIcon(gameState.currentSuit) }}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Player Hand Area -->
    <div class="flex flex-col items-center bg-slate-800/50 p-6 rounded-3xl border border-slate-700 relative mt-8">
      
      <div class="absolute -top-5 px-6 py-2 rounded-full font-black text-sm tracking-widest uppercase transition-all"
           :class="isMyTurn ? 'bg-amber-500 text-slate-900 shadow-[0_0_15px_rgba(245,158,11,0.5)]' : 'bg-slate-700 text-slate-400'">
        {{ isMyTurn ? 'Your Turn' : 'Waiting...' }}
      </div>

      <div v-if="showSuitPicker" class="absolute -top-24 bg-slate-800 p-4 rounded-2xl shadow-2xl flex gap-4 border border-amber-500 z-50">
        <button @click="selectSuit('S')" class="text-3xl hover:scale-125 transition-transform text-slate-300">♠</button>
        <button @click="selectSuit('C')" class="text-3xl hover:scale-125 transition-transform text-slate-300">♣</button>
        <button @click="selectSuit('H')" class="text-3xl hover:scale-125 transition-transform text-red-500">♥</button>
        <button @click="selectSuit('D')" class="text-3xl hover:scale-125 transition-transform text-red-500">♦</button>
      </div>

      <div class="flex flex-wrap justify-center gap-2 mt-4 min-h-[144px]">
        <TransitionGroup name="hand">
          <PlayingCard 
            v-for="card in myPlayer?.hand" 
            :key="card.id"
            :card="card"
            :is-playable="isMyTurn && isValidPlay(card)"
            @play="handlePlay"
            class="hover:z-10"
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
    // Attack defense logic
    if (card.rank === '3' && top.rank === '2' && card.suit === top.suit) return true
    if (card.rank === '2' || card.rank === 'A' || card.suit === 'J') return true
    return false
  }
  
  // Normal play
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
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.hand-enter-from {
  opacity: 0;
  transform: translateY(50px) scale(0.8);
}
.hand-leave-to {
  opacity: 0;
  transform: translateY(-150px) scale(0.5);
}
</style>
