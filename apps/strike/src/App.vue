<template>
  <div class="min-h-[100dvh] flex flex-col select-none">
    <!-- Unified 3-Zone Top Bar -->
    <header class="topbar">
      <div class="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-4">
        <!-- Zone 1: Brand Wordmark -->
        <div class="flex items-center gap-2 min-w-0">
          <a
            href="/"
            class="font-display font-bold text-sm sm:text-[15px] text-[var(--text-primary)] no-underline whitespace-nowrap shrink-0 hover:text-[var(--accent)] transition-colors"
          >
            ← yeardayhour
          </a>
          <span class="text-[var(--text-muted)]" aria-hidden="true">·</span>
          <span class="font-display font-semibold text-sm text-[var(--text-secondary)] whitespace-nowrap truncate">
            Strike 3D
          </span>
        </div>

        <!-- Zone 2: Clean Text Controls -->
        <nav class="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            @click="rulesOpen = true"
            class="h-9 px-2.5 rounded-lg text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            규칙
          </button>

          <button
            type="button"
            @click="sound.toggleMute"
            :aria-label="sound.isMuted.value ? '효과음 켜기' : '효과음 끄기'"
            class="h-9 px-2.5 rounded-lg text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
          >
            <VolumeX v-if="sound.isMuted.value" class="w-4 h-4" />
            <Volume2 v-else class="w-4 h-4" />
            <span class="hidden sm:inline">{{ sound.isMuted.value ? '음소거' : '효과음' }}</span>
          </button>

          <button
            v-if="game.state.status !== 'menu'"
            type="button"
            @click="game.backToMenu"
            class="h-9 px-2.5 sm:px-3 rounded-xl text-xs font-semibold border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            나가기
          </button>
        </nav>

        <!-- Zone 3: Theme Switch -->
        <div class="flex items-center shrink-0">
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
                <Sun v-if="theme === 'light'" class="w-2.5 h-2.5" />
                <Moon v-else class="w-2.5 h-2.5" />
              </span>
            </span>
            <span class="hidden sm:inline text-xs font-semibold">{{ theme === 'dark' ? '다크' : '라이트' }}</span>
          </button>
        </div>
      </div>
    </header>

    <div class="max-w-6xl mx-auto w-full flex-1 flex flex-col px-3 sm:px-6 py-4 sm:py-6">
      <!-- 1. MAIN MENU -->
      <main
        v-if="game.state.status === 'menu'"
        class="flex-1 flex flex-col items-center justify-center max-w-2xl mx-auto w-full space-y-5 py-2"
      >
        <div class="text-center space-y-2">
          <p class="font-mono-num text-xs text-[var(--text-muted)]">
            2–5인 주사위 배틀 · 공식 룰 · 온라인 &amp; 로컬
          </p>
          <h1 class="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Strike 3D
          </h1>
          <p class="text-[var(--text-secondary)] max-w-lg mx-auto text-sm sm:text-base leading-relaxed">
            투기장에 주사위를 던져 같은 숫자를 회수하세요. 멈출지, 더 던질지 매 순간 결정하는 리스크 배틀입니다.
          </p>
        </div>

        <!-- Invited Room Quick Join Banner -->
        <div
          v-if="invitedRoomCode"
          class="w-full p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="space-y-0.5">
            <p class="text-xs font-semibold text-[var(--accent)]">초대 링크로 접속했습니다</p>
            <p class="font-display font-bold text-sm text-[var(--text-primary)]">
              방 <span class="font-mono-num">{{ invitedRoomCode }}</span> 에 바로 참여할까요?
            </p>
          </div>
          <button
            type="button"
            @click="handleQuickJoinInvited"
            class="h-10 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-xs sm:text-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            바로 입장하기
          </button>
        </div>

        <!-- Main Console Setup -->
        <div class="switch-console-frame w-full">
          <div class="joycon-rail joycon-left" aria-hidden="true"></div>
          <div class="p-5 sm:p-7 space-y-5">
            <!-- Mode Tabs (Sliding Apple Segmented Control) -->
            <div class="relative grid grid-cols-3 p-1 rounded-xl bg-[var(--bg-subtle)]">
              <div
                class="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[var(--bg-elevated)] shadow-sm pointer-events-none transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]"
                :style="{ transform: `translateX(${activeTabIndex * 100}%)` }"
                aria-hidden="true"
              ></div>
              <button
                type="button"
                @click="activeTab = 'online'"
                class="relative z-10 py-2.5 px-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                :class="activeTab === 'online' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'"
              >
                친구와 온라인
              </button>
              <button
                type="button"
                @click="activeTab = 'local'"
                class="relative z-10 py-2.5 px-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                :class="activeTab === 'local' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'"
              >
                한 기기 로컬
              </button>
              <button
                type="button"
                @click="activeTab = 'ai'"
                class="relative z-10 py-2.5 px-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                :class="activeTab === 'ai' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'"
              >
                AI 연습 대전
              </button>
            </div>

            <!-- TAB 1: ONLINE MULTIPLAYER -->
            <div v-if="activeTab === 'online'" class="space-y-4">
              <div class="space-y-1.5">
                <label for="online-name" class="block text-xs font-semibold text-[var(--text-secondary)]">내 닉네임</label>
                <input
                  id="online-name"
                  v-model="playerName"
                  type="text"
                  maxlength="16"
                  placeholder="닉네임을 입력하세요"
                  class="w-full h-11 px-4 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-sm font-medium outline-none focus:border-[var(--accent)]"
                />
              </div>

              <!-- Room Options -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div class="space-y-1.5">
                  <span class="block text-xs font-semibold text-[var(--text-secondary)]">최대 인원</span>
                  <div class="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
                    <button
                      v-for="n in [2, 3, 4, 5]"
                      :key="n"
                      type="button"
                      @click="selectedMaxPlayers = n"
                      class="py-1.5 rounded-lg font-mono-num text-xs font-semibold cursor-pointer transition-colors"
                      :class="selectedMaxPlayers === n ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'"
                    >
                      {{ n }}명
                    </button>
                  </div>
                </div>

                <div class="space-y-1.5">
                  <span class="block text-xs font-semibold text-[var(--text-secondary)]">투기장 충돌 (Strike)</span>
                  <button
                    type="button"
                    @click="strikeImpactEnabled = !strikeImpactEnabled"
                    class="w-full h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors"
                    :class="strikeImpactEnabled
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)]'"
                  >
                    <span>주사위 부딪힘 굴절</span>
                    <span class="font-mono-num">{{ strikeImpactEnabled ? 'ON' : 'OFF' }}</span>
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  @click="handleCreateRoom"
                  class="h-12 px-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  새 방 만들기
                </button>

                <div class="flex gap-2">
                  <input
                    v-model="inputRoomCode"
                    type="text"
                    placeholder="방 코드 (예: STRIKE-AB12)"
                    @keyup.enter="handleJoinRoom"
                    class="flex-1 min-w-0 h-12 px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-mono-num uppercase text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    @click="handleJoinRoom"
                    class="h-12 px-4 rounded-xl bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0"
                  >
                    입장
                  </button>
                </div>
              </div>
            </div>

            <!-- TAB 2: LOCAL HOTSEAT -->
            <div v-else-if="activeTab === 'local'" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="space-y-1.5">
                  <span class="block text-xs font-semibold text-[var(--text-secondary)]">참여 인원</span>
                  <div class="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
                    <button
                      v-for="n in [2, 3, 4, 5]"
                      :key="n"
                      type="button"
                      @click="localPlayerCount = n"
                      class="py-1.5 rounded-lg font-mono-num text-xs font-semibold cursor-pointer transition-colors"
                      :class="localPlayerCount === n ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'"
                    >
                      {{ n }}명
                    </button>
                  </div>
                </div>

                <div class="space-y-1.5">
                  <span class="block text-xs font-semibold text-[var(--text-secondary)]">투기장 충돌 (Strike)</span>
                  <button
                    type="button"
                    @click="strikeImpactEnabled = !strikeImpactEnabled"
                    class="w-full h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors"
                    :class="strikeImpactEnabled
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)]'"
                  >
                    <span>주사위 부딪힘 굴절</span>
                    <span class="font-mono-num">{{ strikeImpactEnabled ? 'ON' : 'OFF' }}</span>
                  </button>
                </div>
              </div>

              <!-- Quick Editable Player Names -->
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <input
                  v-for="idx in localPlayerCount"
                  :key="idx"
                  v-model="localNames[idx - 1]"
                  type="text"
                  maxlength="12"
                  :placeholder="`플레이어 ${idx}`"
                  class="h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="button"
                @click="handleStartLocal"
                class="w-full h-12 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {{ localPlayerCount }}인 로컬 게임 시작 (각 {{ startingDiceFor(localPlayerCount) }}개)
              </button>
            </div>

            <!-- TAB 3: AI BATTLE -->
            <div v-else-if="activeTab === 'ai'" class="space-y-4">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="space-y-1.5">
                  <label for="ai-player-name" class="block text-xs font-semibold text-[var(--text-secondary)]">내 닉네임</label>
                  <input
                    id="ai-player-name"
                    v-model="playerName"
                    type="text"
                    maxlength="16"
                    placeholder="닉네임 입력"
                    class="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div class="space-y-1.5">
                  <span class="block text-xs font-semibold text-[var(--text-secondary)]">투기장 충돌 (Strike)</span>
                  <button
                    type="button"
                    @click="strikeImpactEnabled = !strikeImpactEnabled"
                    class="w-full h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors"
                    :class="strikeImpactEnabled
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-hairline)] text-[var(--text-secondary)]'"
                  >
                    <span>주사위 부딪힘 굴절</span>
                    <span class="font-mono-num">{{ strikeImpactEnabled ? 'ON' : 'OFF' }}</span>
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  v-for="aiCnt in [1, 2, 3, 4]"
                  :key="aiCnt"
                  type="button"
                  @click="handleStartAi(aiCnt)"
                  class="btn-mode"
                >
                  VS AI {{ aiCnt }}명
                </button>
              </div>
            </div>
          </div>
          <div class="joycon-rail joycon-right" aria-hidden="true"></div>
        </div>

        <!-- Compact Rules Overview -->
        <div class="surface-card w-full p-4 sm:p-5 text-xs text-[var(--text-secondary)] space-y-2.5">
          <div class="flex items-center justify-between pb-2 border-b border-[var(--border-hairline)]">
            <span class="font-display font-bold text-[var(--text-primary)] text-sm">
              핵심 규칙 요약
            </span>
            <button
              type="button"
              @click="rulesOpen = true"
              class="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              상세 규칙 보기
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 leading-relaxed">
            <p><strong class="text-[var(--text-primary)]">연속 투척:</strong> 매칭 실패 시 멈추거나 1개씩 계속 던질 수 있습니다.</p>
            <p><strong class="text-[var(--text-primary)]">올인 (ALL IN):</strong> 투기장이 비면 보유 주사위를 전부 던져야 합니다.</p>
            <p><strong class="text-[var(--text-primary)]">✕ 파괴 &amp; 매칭:</strong> ✕는 즉시 제거, 같은 숫자 2개+ 모이면 모두 회수합니다.</p>
            <p><strong class="text-[var(--text-primary)]">충돌 굴절:</strong> 던진 주사위가 기존 주사위를 맞춰 면을 바꿀 수 있습니다.</p>
          </div>
        </div>
      </main>

      <!-- 2. WAITING LOBBY -->
      <main
        v-else-if="game.state.status === 'waiting_lobby'"
        class="flex-1 flex flex-col items-center justify-center max-w-lg mx-auto w-full py-4 space-y-5"
      >
        <div class="text-center space-y-1.5">
          <p class="font-mono-num text-xs text-[var(--text-muted)]">
            온라인 대기실 · {{ game.state.players.length }} / {{ game.state.maxPlayers }}명
          </p>
          <h2 class="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            <span class="font-mono-num text-[var(--accent)]">{{ game.state.roomCode }}</span>
          </h2>
          <p class="text-[var(--text-secondary)] text-xs sm:text-sm">
            초대 링크를 보내면 친구가 클릭 한 번으로 바로 참여할 수 있습니다.
          </p>
        </div>

        <div class="switch-console-frame w-full">
          <div class="joycon-rail joycon-left" aria-hidden="true"></div>
          <div class="p-5 sm:p-6 space-y-5">
            <!-- Invite Action Row -->
            <div class="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                @click="shareRoomInviteLink"
                class="h-11 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Share2 class="w-4 h-4 shrink-0" />
                <span>초대 링크 공유</span>
              </button>
              <button
                type="button"
                @click="copyRoomCodeOnly"
                class="h-11 px-3 rounded-xl bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Copy class="w-4 h-4 shrink-0" />
                <span>방 코드 복사</span>
              </button>
            </div>

            <!-- Host Settings -->
            <div class="p-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] space-y-3">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[var(--text-secondary)]">최대 인원</span>
                <div class="flex items-center gap-1">
                  <button
                    v-for="n in [2, 3, 4, 5]"
                    :key="n"
                    type="button"
                    :disabled="!game.isHost.value || n < game.state.players.length"
                    @click="game.updateRoomSettings({ maxPlayers: n })"
                    class="w-8 h-7 rounded-lg font-mono-num text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                    :class="game.state.maxPlayers === n ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'"
                  >
                    {{ n }}
                  </button>
                </div>
              </div>

              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[var(--text-secondary)]">투기장 충돌 (Strike Impact)</span>
                <button
                  type="button"
                  :disabled="!game.isHost.value"
                  @click="game.updateRoomSettings({ strikeImpact: !game.state.strikeImpact })"
                  class="px-3 h-7 rounded-lg font-mono-num text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                  :class="game.state.strikeImpact ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'"
                >
                  {{ game.state.strikeImpact ? 'ON' : 'OFF' }}
                </button>
              </div>
            </div>

            <!-- Players List -->
            <div class="space-y-2">
              <div
                v-for="(p, idx) in game.state.players"
                :key="p.id"
                class="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)]"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <div
                    class="w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shrink-0"
                    :style="{ backgroundColor: PLAYER_COLORS[idx % PLAYER_COLORS.length] }"
                  >
                    {{ p.name.substring(0, 1) }}
                  </div>
                  <span class="font-semibold text-sm text-[var(--text-primary)] truncate">{{ p.name }}</span>
                  <span v-if="p.id === game.state.myPlayerId" class="text-[11px] font-semibold text-[var(--accent)] shrink-0">
                    나
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <span v-if="p.connected === false" class="text-[11px] font-medium text-[var(--danger)]">연결 끊김</span>
                  <span v-if="p.isHost" class="font-mono-num text-[11px] font-bold text-[var(--accent)]">HOST</span>
                  <button
                    v-else-if="game.isHost.value"
                    type="button"
                    @click="game.kickPlayer(p.id)"
                    class="text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    내보내기
                  </button>
                </div>
              </div>
            </div>

            <div v-if="game.isHost.value" class="space-y-2">
              <button
                type="button"
                @click="game.startOnlineGame"
                :disabled="game.state.players.length < 2"
                class="w-full h-12 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed font-bold text-base text-white transition-colors cursor-pointer"
              >
                게임 시작하기 ({{ game.state.players.length }}명)
              </button>
              <p v-if="game.state.players.length < 2" class="text-center text-xs text-[var(--text-muted)]">
                최소 2명 이상 모이면 시작할 수 있습니다.
              </p>
            </div>
            <div v-else class="h-12 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center text-xs sm:text-sm font-semibold text-[var(--text-secondary)]">
              방장이 게임을 시작하기를 기다리는 중...
            </div>
          </div>
          <div class="joycon-rail joycon-right" aria-hidden="true"></div>
        </div>
      </main>

      <!-- 3. GAME PLAYING VIEW -->
      <main
        v-else-if="game.state.status === 'playing'"
        class="flex-1 flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_336px] gap-3 sm:gap-6 items-stretch justify-between w-full"
      >
        <!-- MOBILE TOP PLAYER STRIP (Compact, zero-scroll) -->
        <div class="lg:hidden grid gap-1.5" :style="{ gridTemplateColumns: `repeat(${game.state.players.length}, minmax(0, 1fr))` }">
          <div
            v-for="(player, idx) in game.state.players"
            :key="player.id"
            class="relative px-2 py-2 rounded-xl border bg-[var(--bg-elevated)] transition-all text-center"
            :class="[
              idx === game.state.currentPlayerIndex && !player.isEliminated
                ? 'border-[var(--accent)] shadow-[0_0_0_2px_var(--accent-soft)]'
                : 'border-[var(--border-hairline)]',
              player.isEliminated ? 'opacity-45' : ''
            ]"
          >
            <Transition name="emoji-pop">
              <div
                v-if="latestEmojiFor(player.id)"
                :key="latestEmojiFor(player.id)?.id"
                class="absolute -bottom-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow text-sm z-30 pointer-events-none"
              >
                {{ latestEmojiFor(player.id)?.emoji }}
              </div>
            </Transition>

            <div class="flex items-center justify-center gap-1 min-w-0">
              <span
                class="w-2 h-2 rounded-full shrink-0"
                :style="{ backgroundColor: PLAYER_COLORS[idx % PLAYER_COLORS.length] }"
              ></span>
              <span class="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                {{ player.name }}
              </span>
            </div>
            <div class="font-mono-num text-xs font-bold mt-0.5" :class="player.isEliminated ? 'text-[var(--danger)]' : 'text-[var(--accent)]'">
              {{ player.isEliminated ? '탈락' : `${player.diceCount}개` }}
            </div>
          </div>
        </div>

        <!-- CENTER ARENA COLUMN -->
        <div class="flex-1 flex flex-col items-center justify-center gap-3 sm:gap-5 min-w-0">
          <!-- Turn Status Banner -->
          <div class="w-full max-w-xl text-center min-h-[40px] flex flex-col items-center justify-center px-2" aria-live="polite">
            <div
              v-if="game.state.roomCode"
              class="font-mono-num text-[11px] text-[var(--text-muted)] mb-0.5"
            >
              방 {{ game.state.roomCode }} · 충돌 {{ game.state.strikeImpact ? 'ON' : 'OFF' }}
            </div>
            <Transition name="fade" mode="out-in">
              <div :key="game.state.message" class="font-display text-base sm:text-xl font-bold text-[var(--text-primary)] leading-snug">
                {{ game.state.message }}
              </div>
            </Transition>
          </div>

          <!-- 3D Real-Time Physics Arena Bowl -->
          <Arena3D
            :dice="game.state.arenaDice"
            :is-rolling="game.state.turnState === 'rolling'"
            :can-aim="game.isMyTurn.value && (game.state.turnState === 'waiting_to_roll' || game.state.turnState === 'can_pass_or_roll')"
            :is-all-in="game.isAllIn.value"
            :strike-impact="game.state.strikeImpact"
            :is-dark="theme === 'dark'"
            :matched-faces="game.state.matchedFaces"
            :floating-msg="game.state.floatingMsg"
            :throw-animation="game.activeThrowAnimation.value"
            :aim-target-x="game.currentAim.targetX"
            :aim-target-z="game.currentAim.targetZ"
            :aim-power="game.currentAim.power"
            :locked-face="game.currentAim.lockedFace"
            @throw-gesture="(tx, tz, power) => game.rollAction({ targetX: tx, targetZ: tz, power })"
            @aim-change="(tx, tz, power, lockedFace) => game.setAimParams(tx, tz, power, lockedFace)"
            @power-change="(power) => game.setPower(power)"
          />

          <!-- Desktop Quick Reactions & Recent Event Feed -->
          <div class="hidden lg:flex w-full max-w-xl flex-col gap-3">
            <div v-if="game.state.mode === 'online'" class="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
              <span class="text-xs font-semibold text-[var(--text-muted)]">빠른 반응</span>
              <div class="flex items-center gap-1.5">
                <button
                  v-for="em in QUICK_EMOJIS"
                  :key="em"
                  type="button"
                  @click="game.sendEmoji(em)"
                  class="pressable w-9 h-9 rounded-xl bg-[var(--bg-input)] hover:bg-[var(--bg-subtle)] text-lg flex items-center justify-center cursor-pointer"
                >
                  {{ em }}
                </button>
              </div>
            </div>

            <div v-if="game.state.logs.length > 0" class="px-4 py-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-1">
              <div class="text-[11px] font-semibold text-[var(--text-muted)] mb-1">최근 기록</div>
              <div
                v-for="log in game.state.logs.slice(0, 3)"
                :key="log.id"
                class="text-xs text-[var(--text-secondary)] truncate"
              >
                {{ log.text }}
              </div>
            </div>
          </div>
        </div>

        <!-- MOBILE BOTTOM THUMB ACTION DOCK -->
        <div class="lg:hidden w-full pt-1 pb-[max(8px,env(safe-area-inset-bottom))] space-y-2">
          <template v-if="game.isMyTurn.value">
            <div class="flex gap-2">
              <button
                type="button"
                @click="game.rollAction()"
                :disabled="isTurnBusy"
                class="pressable flex-1 h-12 px-4 rounded-2xl font-display font-bold text-sm text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-sm"
                :class="game.isAllIn.value ? 'bg-[var(--joycon-coral)]' : 'bg-[var(--accent)]'"
              >
                <span v-if="game.state.turnState === 'rolling'">주사위 던지는 중...</span>
                <span v-else-if="game.state.turnState === 'resolving'">결과 판정 중...</span>
                <span v-else-if="game.isAllIn.value">ALL IN! {{ game.activePlayer.value?.diceCount }}개 모두 던지기</span>
                <span v-else-if="game.state.turnState === 'can_pass_or_roll'">1개 더 던지기</span>
                <span v-else>주사위 1개 던지기</span>
              </button>

              <button
                v-if="game.state.turnState === 'can_pass_or_roll'"
                type="button"
                @click="game.passTurn"
                class="pressable h-12 px-4 rounded-2xl font-semibold text-sm text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] cursor-pointer whitespace-nowrap shrink-0"
              >
                턴 넘기기
              </button>
            </div>
            <p v-if="game.isAllIn.value && game.state.turnState === 'can_pass_or_roll'" class="text-[11px] text-[var(--danger)] text-center font-medium">
              투기장이 비었습니다. 계속 던지면 올인됩니다!
            </p>
          </template>

          <template v-else>
            <div class="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
              <span class="text-xs font-semibold text-[var(--text-secondary)] truncate pl-1">
                {{ game.activePlayer.value?.name }} 님의 턴 진행 중
              </span>
              <div v-if="game.state.mode === 'online'" class="flex items-center gap-1 shrink-0">
                <button
                  v-for="em in QUICK_EMOJIS"
                  :key="em"
                  type="button"
                  @click="game.sendEmoji(em)"
                  class="w-9 h-9 rounded-xl bg-[var(--bg-input)] active:scale-90 text-base flex items-center justify-center cursor-pointer"
                >
                  {{ em }}
                </button>
              </div>
            </div>
          </template>
        </div>

        <!-- DESKTOP RIGHT PLAYER ROSTER -->
        <aside class="hidden lg:flex flex-col gap-3 w-full">
          <PlayerDashboard
            v-for="(player, idx) in game.state.players"
            :key="player.id"
            :player="player"
            :player-index="idx"
            :is-active="idx === game.state.currentPlayerIndex"
            :is-me="game.state.mode === 'online' ? player.id === game.state.myPlayerId : game.state.mode === 'ai' ? player.id === 1 : false"
            :is-all-in="game.isAllIn.value"
            :can-control="idx === game.state.currentPlayerIndex && game.isMyTurn.value"
            :game-state="game.state"
            :latest-emoji="latestEmojiFor(player.id)"
            @roll="game.rollAction()"
            @pass="game.passTurn()"
          />

          <p class="text-[11px] text-[var(--text-muted)] text-center pt-1">
            단축키 · Space 던지기 · P 턴 넘기기
          </p>
        </aside>
      </main>

      <!-- 4. GAME OVER VIEW -->
      <main v-else-if="game.state.status === 'gameover'" class="flex-1 flex flex-col items-center justify-center py-8">
        <div class="switch-console-frame max-w-md w-full">
          <div class="joycon-rail joycon-left" aria-hidden="true"></div>
          <div class="p-6 sm:p-8 text-center space-y-5">
            <p class="font-mono-num text-xs text-[var(--text-muted)]">GAME OVER</p>
            <div class="text-5xl">🏆</div>
            <h2 class="font-display text-2xl font-extrabold text-[var(--text-primary)]">
              {{ game.state.message }}
            </h2>

            <!-- Final Standings -->
            <div class="space-y-1.5 text-left">
              <div
                v-for="(p, idx) in sortedStandings"
                :key="p.id"
                class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-hairline)] text-xs sm:text-sm"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-mono-num font-bold text-[var(--text-muted)] w-4">{{ idx + 1 }}.</span>
                  <span class="font-semibold text-[var(--text-primary)] truncate">{{ p.name }}</span>
                </div>
                <span class="font-mono-num font-bold" :class="p.isEliminated ? 'text-[var(--danger)]' : 'text-[var(--success)]'">
                  {{ p.isEliminated ? '탈락' : `${p.diceCount}개 생존` }}
                </span>
              </div>
            </div>

            <!-- Rematch / Navigation Controls -->
            <div class="space-y-2.5 pt-1">
              <template v-if="game.state.mode === 'online'">
                <template v-if="game.isHost.value">
                  <button
                    type="button"
                    @click="game.restartOnlineGame"
                    class="w-full h-12 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl font-semibold text-sm transition-colors cursor-pointer"
                  >
                    같은 멤버로 바로 다시 하기
                  </button>
                  <button
                    type="button"
                    @click="game.backToOnlineLobby"
                    class="w-full h-11 bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--text-primary)] rounded-xl font-semibold text-sm transition-colors cursor-pointer"
                  >
                    대기실로 돌아가기
                  </button>
                </template>
                <p v-else class="text-xs text-[var(--text-secondary)] py-2">
                  방장이 다음 판을 시작하면 자동으로 진행됩니다.
                </p>
              </template>

              <template v-else>
                <button
                  type="button"
                  @click="handlePlayAgainLocalOrAi"
                  class="w-full h-12 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-xl font-semibold text-sm transition-colors cursor-pointer"
                >
                  한 판 더 하기
                </button>
              </template>

              <button
                type="button"
                @click="game.backToMenu"
                class="w-full h-11 bg-[var(--bg-input)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] rounded-xl font-semibold text-sm transition-colors cursor-pointer"
              >
                메인 메뉴로 나가기
              </button>
            </div>
          </div>
          <div class="joycon-rail joycon-right" aria-hidden="true"></div>
        </div>
      </main>
    </div>

    <!-- Custom Rules Modal -->
    <RulesModal :open="rulesOpen" @close="rulesOpen = false" />

    <!-- Bottom Toast -->
    <Transition name="fade">
      <div
        v-if="game.toastBanner.value"
        role="status"
        aria-live="polite"
        class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[var(--text-primary)] text-[var(--bg-elevated)] text-xs sm:text-sm font-semibold shadow-lg whitespace-nowrap max-w-[90vw] truncate"
      >
        {{ game.toastBanner.value }}
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Sun, Moon, Volume2, VolumeX, Share2, Copy } from 'lucide-vue-next'
import { useGame } from './composables/useGame'
import { useSound } from './composables/useSound'
import Arena3D from './components/Arena3D.vue'
import PlayerDashboard from './components/PlayerDashboard.vue'
import RulesModal from './components/RulesModal.vue'

const PLAYER_COLORS = ['#0071e3', '#ff3b30', '#10b981', '#f59e0b', '#8b5cf6']
const QUICK_EMOJIS = ['🔥', '😱', '😂', '👏', '💀']
const NAME_STORAGE_KEY = 'strike-player-name'

const game = useGame()
const sound = useSound()

const activeTab = ref<'online' | 'local' | 'ai'>('online')
const activeTabIndex = computed(() => (activeTab.value === 'online' ? 0 : activeTab.value === 'local' ? 1 : 2))
const playerName = ref('플레이어')
const inputRoomCode = ref('')
const invitedRoomCode = ref('')
const selectedMaxPlayers = ref(4)
const localPlayerCount = ref(2)
const localNames = ref<string[]>(['플레이어 1', '플레이어 2', '플레이어 3', '플레이어 4', '플레이어 5'])
const strikeImpactEnabled = ref(true)
const lastAiCount = ref(2)
const rulesOpen = ref(false)
const theme = ref<'light' | 'dark'>('light')

const startingDiceFor = (count: number) => (count <= 2 ? 8 : count === 3 ? 7 : count === 4 ? 6 : 5)

const isTurnBusy = computed(
  () => game.state.turnState === 'rolling' || game.state.turnState === 'resolving'
)

const sortedStandings = computed(() => {
  return [...game.state.players].sort((a, b) => {
    if (a.isEliminated !== b.isEliminated) return a.isEliminated ? 1 : -1
    return b.diceCount - a.diceCount
  })
})

const latestEmojiFor = (playerId: string | number) => {
  const list = game.emojiBubbles.value.filter((b) => b.playerId === playerId)
  return list.length > 0 ? list[list.length - 1] : undefined
}

watch(playerName, (val) => {
  try {
    if (val.trim()) localStorage.setItem(NAME_STORAGE_KEY, val.trim())
  } catch (_e) {}
})

const handleKeyDown = (e: KeyboardEvent) => {
  if (rulesOpen.value || game.state.status !== 'playing') return
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return

  if ((e.code === 'Space' || e.code === 'Enter') && game.isMyTurn.value && !isTurnBusy.value) {
    e.preventDefault()
    game.rollAction()
  } else if ((e.key === 'p' || e.key === 'P') && game.isMyTurn.value && game.state.turnState === 'can_pass_or_roll') {
    e.preventDefault()
    game.passTurn()
  }
}

onMounted(() => {
  const attr = document.documentElement.getAttribute('data-theme')
  theme.value = attr === 'dark' ? 'dark' : 'light'

  try {
    const savedName = localStorage.getItem(NAME_STORAGE_KEY)
    if (savedName) playerName.value = savedName
  } catch (_e) {}

  const params = new URLSearchParams(window.location.search)
  const roomParam = params.get('room')
  if (roomParam) {
    const cleaned = roomParam.toUpperCase().trim()
    invitedRoomCode.value = cleaned
    inputRoomCode.value = cleaned
    activeTab.value = 'online'
  } else {
    // Rejoin active room if page was refreshed mid-session
    game.tryRejoinSavedRoom(playerName.value)
  }

  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})

const toggleTheme = () => {
  const next = theme.value === 'dark' ? 'light' : 'dark'
  theme.value = next
  document.documentElement.setAttribute('data-theme', next)
  try {
    localStorage.setItem('portal-theme', next)
  } catch (_e) {}
}

const getInviteUrl = (roomCode: string) => {
  return `${window.location.origin}/strike/?room=${encodeURIComponent(roomCode)}`
}

const shareRoomInviteLink = async () => {
  const roomCode = game.state.roomCode
  if (!roomCode) return
  const url = getInviteUrl(roomCode)
  const shareText = `Strike 3D 주사위 배틀에 초대합니다! (방 코드: ${roomCode})`

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: 'Strike 3D 방 초대',
        text: shareText,
        url
      })
      return
    } catch (_e) {
      // Fall through to clipboard if cancelled or unsupported
    }
  }

  try {
    await navigator.clipboard.writeText(url)
    game.notify('원클릭 초대 링크가 복사되었습니다!')
  } catch (_e) {
    game.notify(`방 코드: ${roomCode}`)
  }
}

const copyRoomCodeOnly = async () => {
  const roomCode = game.state.roomCode
  if (!roomCode) return
  try {
    await navigator.clipboard.writeText(roomCode)
    game.notify(`방 코드 ${roomCode} 복사 완료!`)
  } catch (_e) {
    game.notify(`방 코드: ${roomCode}`)
  }
}

const handleCreateRoom = () => {
  const name = playerName.value.trim() || '플레이어 1'
  playerName.value = name
  game.createOnlineRoom(name, selectedMaxPlayers.value, strikeImpactEnabled.value)
}

const handleJoinRoom = () => {
  const name = playerName.value.trim() || '플레이어'
  const code = inputRoomCode.value.trim()
  if (!code) {
    game.notify('방 코드를 입력해주세요.')
    return
  }
  invitedRoomCode.value = ''
  game.joinOnlineRoom(code, name)
}

const handleQuickJoinInvited = () => {
  const name = playerName.value.trim() || '플레이어'
  const code = invitedRoomCode.value
  invitedRoomCode.value = ''
  game.joinOnlineRoom(code, name)
}

const handleStartLocal = () => {
  game.startNewGame(localPlayerCount.value, localNames.value, strikeImpactEnabled.value)
}

const handleStartAi = (aiCnt: number) => {
  lastAiCount.value = aiCnt
  game.startAiGame(aiCnt, playerName.value.trim() || '나', strikeImpactEnabled.value)
}

const handlePlayAgainLocalOrAi = () => {
  if (game.state.mode === 'ai') {
    game.startAiGame(lastAiCount.value, playerName.value.trim() || '나', strikeImpactEnabled.value)
  } else {
    game.startNewGame(localPlayerCount.value, localNames.value, strikeImpactEnabled.value)
  }
}
</script>

<style scoped>
.btn-mode {
  @apply py-3 px-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--accent)] transition-colors text-center cursor-pointer whitespace-nowrap;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.fade-enter-from {
  opacity: 0;
  transform: translateY(-4px);
}

.fade-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

.emoji-pop-enter-active,
.emoji-pop-leave-active {
  transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}
.emoji-pop-enter-from {
  opacity: 0;
  transform: translate(-50%, 6px) scale(0.6);
}
.emoji-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px) scale(0.8);
}
</style>
