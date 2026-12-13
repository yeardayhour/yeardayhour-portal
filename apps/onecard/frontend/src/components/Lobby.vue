<template>
  <div class="flex-1 flex flex-col items-center justify-center space-y-6 max-w-md mx-auto w-full py-6">
    <div class="text-center space-y-2">
      <p class="font-mono-num text-xs text-[var(--text-muted)]">실시간 멀티플레이어 카드 게임 · Socket.IO</p>
      <h1 class="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)]">
        One Card
      </h1>
      <p class="text-sm text-[var(--text-secondary)]">닉네임과 방 코드를 입력해 친구들과 바로 대전하세요.</p>
    </div>

    <div class="switch-console-frame w-full">
      <div class="joycon-rail joycon-left" aria-hidden="true"></div>
      <div class="p-6 sm:p-7 space-y-5">
        <div
          v-if="errorMsg"
          class="p-3.5 rounded-xl bg-[rgba(217,45,32,0.1)] text-[var(--danger)] text-xs font-semibold border border-[rgba(217,45,32,0.28)]"
        >
          {{ errorMsg }}
        </div>

        <div class="space-y-4">
          <div>
            <label for="oc-nickname" class="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">닉네임</label>
            <input
              id="oc-nickname"
              v-model="name"
              type="text"
              placeholder="사용할 이름을 입력하세요"
              class="w-full h-11 bg-[var(--bg-input)] border border-[var(--border-hairline)] rounded-xl px-4 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label for="oc-room" class="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">방 코드</label>
            <input
              id="oc-room"
              v-model="room"
              type="text"
              placeholder="예: 1234"
              class="w-full h-11 bg-[var(--bg-input)] border border-[var(--border-hairline)] rounded-xl px-4 text-sm text-[var(--text-primary)] font-mono-num uppercase tracking-widest outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            type="button"
            @click="handleJoin"
            :disabled="!name.trim() || !room.trim()"
            class="w-full h-11 rounded-xl font-semibold text-sm bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            방 입장하기
          </button>

          <button
            type="button"
            @click="copyRoomInviteLink"
            class="w-full h-11 rounded-xl font-semibold text-sm bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>방 초대 메시지 복사</span>
          </button>
        </div>
      </div>
      <div class="joycon-rail joycon-right" aria-hidden="true"></div>
    </div>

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
import { ref } from 'vue'
import { useSocket } from '../composables/useSocket'

const { joinRoom, errorMsg } = useSocket()

const name = ref('')
const room = ref(Math.floor(1000 + Math.random() * 9000).toString())
const toastMessage = ref('')
let toastTimer: number | undefined

const showToast = (msg: string) => {
  toastMessage.value = msg
  if (toastTimer) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastMessage.value = ''
  }, 2600)
}

const handleJoin = () => {
  if (name.value.trim() && room.value.trim()) {
    joinRoom(room.value.toUpperCase().trim(), name.value.trim())
  }
}

const copyRoomInviteLink = async () => {
  const roomCode = room.value.toUpperCase().trim() || '1234'
  const shareUrl = `${window.location.origin}/onecard/`
  const textContent = `[원카드 온라인 방 초대]\n방 코드: ${roomCode}\n접속 주소: ${shareUrl}`

  try {
    await navigator.clipboard.writeText(textContent)
    showToast(`방 코드(${roomCode}) 초대 메시지가 복사되었습니다.`)
  } catch (e) {
    showToast(`방 코드: ${roomCode}`)
  }
}
</script>
