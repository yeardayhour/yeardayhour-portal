<template>
  <div class="flex-1 flex flex-col items-center justify-center space-y-8 max-w-md mx-auto w-full">
    <div class="text-center space-y-4">
      <h1 class="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-amber-500 drop-shadow-md tracking-tighter">
        ONE CARD
      </h1>
      <p class="text-slate-400">Join a room to play with friends online</p>
    </div>

    <div class="bg-slate-800 p-8 rounded-3xl shadow-xl w-full border border-slate-700 space-y-6">
      <div v-if="errorMsg" class="p-4 bg-red-900/50 text-red-400 rounded-xl text-sm font-bold border border-red-500/50">
        {{ errorMsg }}
      </div>
      
      <div class="space-y-4">
        <div>
          <label class="block text-sm font-bold text-slate-400 mb-2">Nickname</label>
          <input 
            v-model="name"
            type="text" 
            placeholder="Enter your name" 
            class="w-full bg-slate-900 border border-slate-600 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
          />
        </div>
        <div>
          <label class="block text-sm font-bold text-slate-400 mb-2">Room Code</label>
          <input 
            v-model="room"
            type="text" 
            placeholder="e.g. 1234" 
            class="w-full bg-slate-900 border border-slate-600 rounded-xl px-4 py-3 text-white font-mono uppercase tracking-widest focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
          />
        </div>
        
        <button 
          @click="handleJoin"
          :disabled="!name || !room"
          class="w-full py-4 rounded-xl font-bold text-lg bg-amber-600 hover:bg-amber-500 text-white transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(217,119,6,0.4)]"
        >
          Join Game
        </button>

        <button 
          @click="copyRoomInviteLink"
          class="w-full py-3.5 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition-all active:scale-95 flex items-center justify-center gap-2 shadow-md border border-indigo-400/40 cursor-pointer"
        >
          <span>📋 방 초대 링크 복사</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useSocket } from '../composables/useSocket'

const { joinRoom, errorMsg } = useSocket()

const name = ref('')
const room = ref(Math.floor(1000 + Math.random() * 9000).toString())

const handleJoin = () => {
  if (name.value.trim() && room.value.trim()) {
    joinRoom(room.value.toUpperCase().trim(), name.value.trim())
  }
}

const copyRoomInviteLink = () => {
  const roomCode = room.value.toUpperCase().trim() || '1234'
  const shareUrl = `${window.location.origin}/onecard/`
  const textContent = `[원카드 온라인 방 초대]\n방 코드: ${roomCode}\n접속 주소: ${shareUrl}`

  try {
    navigator.clipboard.writeText(textContent)
    alert(`[📋 방 초대 복사 완료!]\n\n방 코드: ${roomCode}\n접속 주소: ${shareUrl}\n\n초대 메시지가 클립보드에 복사되었습니다! 친구에게 바로 붙여넣기(Ctrl+V)하세요.`)
  } catch (e) {
    prompt('아래 초대 메시지를 복사해 공유하세요:', textContent)
  }
}
</script>
