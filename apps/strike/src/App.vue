<template>
  <div class="min-h-screen flex flex-col select-none">
    <!-- Unified 3-Zone Top Bar -->
    <header class="topbar">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div class="flex items-center gap-2.5 min-w-0">
          <a href="/" class="font-display font-bold text-[15px] text-[var(--text-primary)] no-underline whitespace-nowrap">
            ← yeardayhour
          </a>
          <span class="text-[var(--text-muted)]" aria-hidden="true">·</span>
          <span class="font-display font-semibold text-sm text-[var(--text-secondary)] truncate">Strike 3D</span>
        </div>

        <div class="flex items-center gap-2.5">
          <span
            v-if="game.state.status === 'playing' && game.state.roomCode"
            class="font-mono-num text-xs font-semibold text-[var(--accent)] px-2.5 py-1 rounded-lg bg-[var(--accent-soft)]"
          >
            방 {{ game.state.roomCode }}
          </span>

          <button
            v-if="game.state.roomCode"
            type="button"
            @click="copyRoomInviteLink"
            class="h-9 px-3 rounded-xl text-xs font-semibold border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
          >
            초대 복사
          </button>

          <button
            v-if="game.state.status !== 'menu'"
            type="button"
            @click="game.backToMenu"
            class="h-9 px-3 rounded-xl text-xs font-semibold border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            메뉴로
          </button>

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

    <div class="max-w-6xl mx-auto w-full flex-1 flex flex-col px-4 sm:px-6 py-8">
      <!-- MAIN MENU -->
      <main v-if="game.state.status === 'menu'" class="flex-1 flex flex-col items-center justify-center max-w-2xl mx-auto w-full space-y-6">
        <div class="text-center space-y-2">
          <p class="font-mono-num text-xs text-[var(--text-muted)]">3D 물리 주사위 배틀 아레나 · Socket.IO</p>
          <h1 class="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)]">
            Strike 3D
          </h1>
          <p class="text-[var(--text-secondary)] max-w-lg mx-auto text-sm sm:text-base leading-relaxed">
            투기장으로 주사위를 던져 숫자를 맞추고 상대의 주사위를 회수하세요. 마지막까지 주사위를 지키는 플레이어가 승리합니다.
          </p>
        </div>

        <div class="switch-console-frame w-full">
          <div class="joycon-rail joycon-left" aria-hidden="true"></div>
          <div class="p-6 sm:p-8 space-y-6">
            <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
              <button
                type="button"
                @click="activeTab = 'online'"
                class="py-2.5 px-2 rounded-lg font-semibold text-xs sm:text-sm transition-all cursor-pointer"
                :class="activeTab === 'online' ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'"
              >
                온라인 멀티
              </button>
              <button
                type="button"
                @click="activeTab = 'local'"
                class="py-2.5 px-2 rounded-lg font-semibold text-xs sm:text-sm transition-all cursor-pointer"
                :class="activeTab === 'local' ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'"
              >
                로컬 핫시트
              </button>
              <button
                type="button"
                @click="activeTab = 'ai'"
                class="py-2.5 px-2 rounded-lg font-semibold text-xs sm:text-sm transition-all cursor-pointer"
                :class="activeTab === 'ai' ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'"
              >
                AI 대전
              </button>
            </div>

            <!-- TAB 1: ONLINE MULTIPLAYER -->
            <div v-if="activeTab === 'online'" class="space-y-4">
              <div class="space-y-1.5">
                <label class="block text-xs font-semibold text-[var(--text-secondary)]">내 닉네임</label>
                <input
                  v-model="playerName"
                  type="text"
                  placeholder="닉네임 입력"
                  class="w-full h-11 px-4 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-sm font-medium outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  @click="handleCreateRoom"
                  class="h-11 px-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  멀티플레이 방 생성
                </button>

                <div class="flex gap-2">
                  <input
                    v-model="inputRoomCode"
                    type="text"
                    placeholder="방 코드 (예: STRIKE-1234)"
                    class="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-mono-num uppercase text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    @click="handleJoinRoom"
                    class="h-11 px-4 rounded-xl bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-semibold text-sm cursor-pointer"
                  >
                    입장
                  </button>
                </div>
              </div>
            </div>

            <!-- TAB 2: LOCAL HOTSEAT -->
            <div v-else-if="activeTab === 'local'" class="space-y-4">
              <p class="text-xs text-[var(--text-secondary)] text-center">한 기기에서 번갈아가며 턴을 진행합니다.</p>
              <div class="grid grid-cols-3 gap-2.5">
                <button type="button" @click="game.startNewGame(2)" class="btn-mode">2인 (8개씩)</button>
                <button type="button" @click="game.startNewGame(3)" class="btn-mode">3인 (7개씩)</button>
                <button type="button" @click="game.startNewGame(4)" class="btn-mode">4인 (6개씩)</button>
              </div>
            </div>

            <!-- TAB 3: SINGLE AI BATTLE -->
            <div v-else-if="activeTab === 'ai'" class="space-y-4">
              <p class="text-xs text-[var(--text-secondary)] text-center">AI 플레이어와 주사위 획득 대결을 벌입니다.</p>
              <div class="grid grid-cols-3 gap-2.5">
                <button type="button" @click="game.startAiGame(1)" class="btn-mode">1:1 VS AI 1명</button>
                <button type="button" @click="game.startAiGame(2)" class="btn-mode">1:2 VS AI 2명</button>
                <button type="button" @click="game.startAiGame(3)" class="btn-mode">1:3 VS AI 3명</button>
              </div>
            </div>
          </div>
          <div class="joycon-rail joycon-right" aria-hidden="true"></div>
        </div>

        <!-- RULES -->
        <div class="surface-card w-full p-5 sm:p-6 text-xs text-[var(--text-secondary)] space-y-2.5">
          <div class="font-display font-bold text-[var(--text-primary)] text-sm pb-2 border-b border-[var(--border-hairline)]">
            스트라이크 (Strike) 공식 규칙
          </div>
          <ul class="list-disc list-inside space-y-1.5 leading-relaxed">
            <li><strong class="text-[var(--text-primary)]">턴 시작 시:</strong> 내 차례가 되면 반드시 주사위 최소 1개를 투기장으로 굴려야 합니다.</li>
            <li><strong class="text-[var(--text-primary)]">'X' 면 주사위:</strong> 투기장에서 즉시 파괴되어 제거됩니다.</li>
            <li><strong class="text-[var(--text-primary)]">숫자 세트 매칭:</strong> 같은 숫자의 주사위는 모두 내 손으로 회수되며 턴이 종료됩니다.</li>
            <li><strong class="text-[var(--text-primary)]">매칭 실패 시:</strong> 1개를 굴린 뒤 일치하는 숫자가 없으면 [턴 넘기기] 또는 [추가 굴리기]를 선택합니다.</li>
            <li><strong class="text-[var(--text-primary)]">ALL IN:</strong> 경기장에 주사위가 0개면 보유한 모든 주사위를 던져야 합니다.</li>
          </ul>
        </div>
      </main>

      <!-- WAITING LOBBY -->
      <main v-else-if="game.state.status === 'waiting_lobby'" class="flex-1 flex flex-col items-center justify-center max-w-md mx-auto w-full py-6 space-y-5">
        <div class="text-center space-y-1.5">
          <p class="font-mono-num text-xs text-[var(--text-muted)]">ONLINE LOBBY</p>
          <h2 class="font-display text-2xl sm:text-3xl font-bold">
            대기실 <span class="font-mono-num text-[var(--accent)]">{{ game.state.roomCode }}</span>
          </h2>
          <p class="text-[var(--text-secondary)] text-xs">친구에게 방 코드를 공유해 함께 참여하세요.</p>
        </div>

        <div class="switch-console-frame w-full">
          <div class="joycon-rail joycon-left" aria-hidden="true"></div>
          <div class="p-6 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="font-semibold text-sm text-[var(--text-secondary)]">참여 플레이어 ({{ game.state.players.length }}/4)</h3>
              <button
                type="button"
                @click="copyRoomInviteLink"
                class="px-3 py-1.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)] font-semibold text-xs border border-[var(--border-hairline)] cursor-pointer"
              >
                초대 복사
              </button>
            </div>

            <div class="space-y-2">
              <div
                v-for="p in game.state.players"
                :key="p.id"
                class="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)]"
              >
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded-full bg-[var(--accent-soft)] flex items-center justify-center font-bold text-xs text-[var(--accent)]">
                    {{ p.name.substring(0, 1) }}
                  </div>
                  <span class="font-semibold text-sm">{{ p.name }}</span>
                </div>
                <span v-if="p.isHost" class="font-mono-num text-[11px] font-bold text-[var(--accent)]">HOST</span>
              </div>
            </div>

            <button
              type="button"
              @click="game.startOnlineGame"
              class="w-full h-12 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] font-bold text-base text-white transition-colors cursor-pointer"
            >
              게임 시작하기
            </button>
          </div>
          <div class="joycon-rail joycon-right" aria-hidden="true"></div>
        </div>
      </main>

      <!-- GAME PLAYING VIEW -->
      <main v-else-if="game.state.status === 'playing'" class="flex-1 flex flex-col lg:flex-row gap-8 items-center lg:items-stretch justify-center w-full py-2">
        <div class="flex-1 flex flex-col items-center justify-center w-full max-w-2xl">
          <div class="mb-5 text-center min-h-[44px] flex items-center justify-center">
            <transition name="fade" mode="out-in">
              <div :key="game.state.message" class="font-display text-lg sm:text-2xl font-bold text-[var(--text-primary)]">
                {{ game.state.message }}
              </div>
            </transition>
          </div>

          <Arena3D
            :dice="game.state.arenaDice"
            :is-evaluating="game.state.turnState === 'evaluating'"
            :matched-faces="game.state.matchedFaces"
            :floating-msg="game.state.floatingMsg"
          />
        </div>

        <div class="w-full lg:w-80 flex flex-col gap-3 overflow-y-auto max-h-[750px] pr-1">
          <PlayerDashboard
            v-for="(player, idx) in game.state.players"
            :key="player.id"
            :player="player"
            :is-active="idx === game.state.currentPlayerIndex"
            :is-all-in="game.isAllIn.value"
            :game-state="game.state"
            @roll="game.rollAction"
            @pass="game.passTurn"
          />
        </div>
      </main>

      <!-- GAME OVER -->
      <main v-else-if="game.state.status === 'gameover'" class="flex-1 flex flex-col items-center justify-center py-10">
        <div class="switch-console-frame max-w-md w-full">
          <div class="joycon-rail joycon-left" aria-hidden="true"></div>
          <div class="p-8 text-center space-y-5">
            <p class="font-mono-num text-xs text-[var(--text-muted)]">GAME OVER</p>
            <div class="text-6xl">🏆</div>
            <h2 class="font-display text-2xl font-bold text-[var(--text-primary)]">{{ game.state.message }}</h2>
            <button
              type="button"
              @click="game.backToMenu"
              class="w-full h-12 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl font-semibold text-base transition-colors cursor-pointer"
            >
              메인 메뉴로 돌아가기
            </button>
          </div>
          <div class="joycon-rail joycon-right" aria-hidden="true"></div>
        </div>
      </main>
    </div>

    <!-- Bottom Toast -->
    <div
      v-if="toastMessage"
      role="status"
      aria-live="polite"
      class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[var(--text-primary)] text-[var(--bg-elevated)] text-sm font-semibold shadow-lg"
    >
      {{ toastMessage }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useGame } from './composables/useGame'
import Arena3D from './components/Arena3D.vue'
import PlayerDashboard from './components/PlayerDashboard.vue'

const game = useGame()
const activeTab = ref<'online' | 'local' | 'ai'>('online')
const playerName = ref('플레이어 1')
const inputRoomCode = ref('')
const theme = ref<'light' | 'dark'>('light')
const toastMessage = ref('')
let toastTimer: number | undefined

const showToast = (msg: string) => {
  toastMessage.value = msg
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastMessage.value = ''
  }, 2800)
}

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

const copyRoomInviteLink = async () => {
  const roomCode = game.state.roomCode || 'STRIKE-LOBBY'
  const inviteUrl = `${window.location.origin}/strike/`
  const textContent = `[Strike 3D 방 초대]\n방 코드: ${roomCode}\n접속 주소: ${inviteUrl}`

  try {
    await navigator.clipboard.writeText(textContent)
    showToast(`방 코드(${roomCode}) 초대 메시지가 복사되었습니다.`)
  } catch (e) {
    showToast(`방 코드: ${roomCode}`)
  }
}

const handleCreateRoom = () => {
  if (!playerName.value.trim()) {
    showToast('닉네임을 입력해주세요.')
    return
  }
  game.createOnlineRoom(playerName.value.trim())
}

const handleJoinRoom = () => {
  if (!playerName.value.trim()) {
    showToast('닉네임을 입력해주세요.')
    return
  }
  if (!inputRoomCode.value.trim()) {
    showToast('방 코드를 입력해주세요.')
    return
  }
  game.joinOnlineRoom(inputRoomCode.value.trim(), playerName.value.trim())
}
</script>

<style scoped>
.btn-mode {
  @apply py-3 px-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--accent)] transition-colors text-center cursor-pointer;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.fade-enter-from {
  opacity: 0;
  transform: translateY(-6px);
}

.fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
