<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm"
        @click.self="$emit('close')"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
          class="modal-sheet w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
        >
          <div class="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div>
              <h2 id="rules-modal-title" class="font-display font-bold text-lg text-[var(--text-primary)]">
                Strike 공식 게임 규칙
              </h2>
              <p class="text-xs text-[var(--text-muted)] mt-0.5">
                주사위를 던져 같은 숫자를 맞추는 리스크 관리 배틀
              </p>
            </div>
            <button
              type="button"
              @click="$emit('close')"
              class="pressable h-9 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] border border-transparent cursor-pointer whitespace-nowrap shrink-0"
            >
              닫기
            </button>
          </div>

          <div class="p-6 overflow-y-auto space-y-5 text-sm text-[var(--text-secondary)] leading-relaxed">
            <!-- Visual Die Faces -->
            <div class="p-4 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-hairline)]">
              <div class="text-xs font-semibold text-[var(--text-primary)] mb-3">
                주사위 6개 면 구성 (숫자 1 대신 ✕ 포함)
              </div>
              <div class="grid grid-cols-6 gap-2 text-center">
                <div class="py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 font-display font-extrabold text-base text-rose-500">
                  ✕
                </div>
                <div
                  v-for="num in [2, 3, 4, 5, 6]"
                  :key="num"
                  class="py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono-num font-bold text-base text-[var(--text-primary)]"
                >
                  {{ num }}
                </div>
              </div>
            </div>

            <div class="space-y-3">
              <div class="space-y-1">
                <h3 class="font-display font-bold text-sm text-[var(--text-primary)]">
                  01. 시작 주사위 및 세팅
                </h3>
                <p class="text-xs sm:text-sm">
                  인원수에 따라 주사위를 나눠 갖습니다 (2인 8개 · 3인 7개 · 4인 6개 · 5인 5개). 게임 시작 시 투기장 중앙에 숫자 주사위(2~6) 1개가 놓입니다.
                </p>
              </div>

              <div class="space-y-1">
                <h3 class="font-display font-bold text-sm text-[var(--text-primary)]">
                  02. 한 턴에 주사위 여러 개 던지기 (연속 투척)
                </h3>
                <p class="text-xs sm:text-sm">
                  내 차례에는 최소 <strong>1개</strong>의 주사위를 던져야 합니다. 매칭에 실패했다면 주사위가 남아 있는 한 <strong>[턴 넘기기]</strong>로 안전하게 멈추거나, <strong>[1개 더 던지기]</strong>를 선택해 한 턴에 원하는 만큼 계속 이어서 던질 수 있습니다.
                </p>
              </div>

              <div class="space-y-1">
                <h3 class="font-display font-bold text-sm text-[var(--text-primary)]">
                  03. 올인 (ALL IN) 규칙
                </h3>
                <p class="text-xs sm:text-sm">
                  내 차례가 시작될 때 투기장이 완전히 비어 있다면(0개), 보유한 <strong>모든 주사위를 한꺼번에</strong> 던져야 합니다. 하나도 맞추지 못하면 그 즉시 탈락합니다.
                </p>
              </div>

              <div class="space-y-1">
                <h3 class="font-display font-bold text-sm text-[var(--text-primary)]">
                  04. ✕ 파괴 &amp; 숫자 매칭 회수
                </h3>
                <p class="text-xs sm:text-sm">
                  <strong>✕</strong> 면이 나온 주사위는 즉시 투기장에서 제거됩니다. 투기장에 <strong>같은 숫자(2~6)가 2개 이상</strong> 모이면 해당 주사위를 모두 내 손으로 회수하고 턴이 즉시 종료됩니다.
                </p>
              </div>

              <div class="space-y-1">
                <h3 class="font-display font-bold text-sm text-[var(--text-primary)]">
                  05. 투기장 충돌 (Strike Impact) &amp; 강약 조절
                </h3>
                <p class="text-xs sm:text-sm">
                  투기장 안의 원하는 위치(중앙 포함)를 터치해 조준하고, <strong>가볍게 · 보통 · 강타</strong> 또는 슬라이더로 세기를 조절해 던질 수 있습니다. 강하게 맞추면 기존 주사위가 튀어 올라 다른 면으로 뒤집힙니다.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
defineProps<{
  open: boolean
}>()

defineEmits(['close'])
</script>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.2s ease;
}
.modal-enter-active .modal-sheet,
.modal-leave-active .modal-sheet {
  transition: transform 0.26s cubic-bezier(0.32, 0.72, 0, 1);
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from .modal-sheet,
.modal-leave-to .modal-sheet {
  transform: translateY(24px);
}
</style>
