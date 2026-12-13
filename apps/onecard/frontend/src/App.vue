<template>
  <div class="min-h-screen flex flex-col relative">
    <!-- Unified 3-Zone Top Bar -->
    <header class="topbar">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <a href="/" class="font-display font-bold text-[15px] text-[var(--text-primary)] no-underline whitespace-nowrap">
            ← yeardayhour
          </a>
          <span class="text-[var(--text-muted)]" aria-hidden="true">·</span>
          <span class="font-display font-semibold text-sm text-[var(--text-secondary)] truncate">One Card Online</span>
        </div>

        <div class="flex items-center gap-2.5">
          <span
            v-if="gameState?.roomId"
            class="font-mono-num text-xs font-semibold text-[var(--accent)] px-2.5 py-1 rounded-lg bg-[var(--accent-soft)]"
          >
            Room {{ gameState.roomId }}
          </span>

          <button
            type="button"
            class="theme-switch"
            role="switch"
            :aria-checked="theme === 'dark'"
            aria-label="라이트/다크 테마 전환"
            @click="toggleTheme"
          >
            <span class="theme-switch-track">
              <span class="theme-switch-thumb">
                <svg v-if="theme === 'light'" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="4"></circle>
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
                </svg>
                <svg v-else width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                </svg>
              </span>
            </span>
            <span class="text-xs font-semibold">{{ theme === 'dark' ? '다크' : '라이트' }}</span>
          </button>
        </div>
      </div>
    </header>

    <main class="flex-1 flex flex-col px-4 sm:px-6 py-6">
      <Lobby v-if="!gameState" />
      <GameBoard v-else />
    </main>

    <!-- Game Over Overlay -->
    <div v-if="gameState?.status === 'finished'" class="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4">
      <div class="switch-console-frame max-w-md w-full">
        <div class="joycon-rail joycon-left" aria-hidden="true"></div>
        <div class="p-8 text-center space-y-5">
          <p class="font-mono-num text-xs text-[var(--text-muted)]">GAME OVER</p>
          <div class="text-5xl">🃏</div>
          <h2 class="font-display text-2xl font-bold text-[var(--text-primary)]">{{ gameState.lastMessage }}</h2>
          <button
            type="button"
            @click="reload"
            class="w-full h-12 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl font-semibold text-base transition-colors cursor-pointer"
          >
            로비로 돌아가기
          </button>
        </div>
        <div class="joycon-rail joycon-right" aria-hidden="true"></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useSocket } from './composables/useSocket'
import Lobby from './components/Lobby.vue'
import GameBoard from './components/GameBoard.vue'

const { gameState } = useSocket()
const theme = ref<'light' | 'dark'>('light')

onMounted(() => {
  const attr = document.documentElement.getAttribute('data-theme')
  theme.value = attr === 'dark' ? 'dark' : 'light'
})

const toggleTheme = () => {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  document.documentElement.setAttribute('data-theme', next)
  try {
    localStorage.setItem('portal-theme', next)
  } catch (e) {}
}

const reload = () => {
  window.location.reload()
}
</script>
