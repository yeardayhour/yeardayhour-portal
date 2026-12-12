<template>
  <div class="min-h-screen bg-slate-900 text-slate-100 font-sans flex flex-col relative overflow-hidden">
    <!-- Background Decor -->
    <div class="absolute inset-0 pointer-events-none opacity-20 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-indigo-900 via-slate-900 to-slate-900"></div>

    <!-- Top Navigation Header -->
    <header class="z-20 p-4 flex items-center justify-between max-w-7xl mx-auto w-full">
      <a 
        href="/"
        class="px-3.5 py-1.5 bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-amber-300 border border-slate-700/80 hover:border-amber-400/50 rounded-xl font-mono font-bold text-xs flex items-center gap-2 transition-all shadow-md active:scale-95 no-underline backdrop-blur-md"
        title="http://yeardayhour.duckdns.org/ 로 이동"
      >
        <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
        <span>yeardayhour.duckdns.org</span>
      </a>
    </header>

    <Lobby v-if="!gameState" class="z-10" />
    <GameBoard v-else class="z-10" />

    <!-- Game Over Overlay -->
    <div v-if="gameState?.status === 'finished'" class="absolute inset-0 z-50 bg-slate-900/90 backdrop-blur-sm flex flex-col items-center justify-center space-y-8">
      <h2 class="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-red-600 drop-shadow-2xl">
        GAME OVER
      </h2>
      <p class="text-3xl font-bold text-white">{{ gameState.lastMessage }}</p>
      
      <button 
        @click="reload" 
        class="px-8 py-4 bg-amber-600 hover:bg-amber-500 rounded-full font-bold text-lg shadow-[0_0_20px_rgba(245,158,11,0.5)] transition-transform hover:scale-105 active:scale-95"
      >
        Back to Lobby
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSocket } from './composables/useSocket'
import Lobby from './components/Lobby.vue'
import GameBoard from './components/GameBoard.vue'

const { gameState } = useSocket()

const reload = () => {
  window.location.reload()
}
</script>
