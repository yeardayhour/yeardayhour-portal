<template>
  <div
    class="p-5 bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-2xl space-y-4"
  >
    <div>
      <p class="font-display text-lg font-bold">
        {{ $t("share-title", { puzzle_number: state.puzzle_number }) }}
      </p>
      <p v-if="!is_hide_answer" class="text-sm font-semibold text-[var(--accent)] mt-1">
        {{
          $t("share-pokemon-name", {
            name: state.translatePokemonName(
              state.statistics.last_correct_guess.name,
              false
            ),
          })
        }}
      </p>
    </div>

    <div class="grid grid-cols-1 zs:grid-cols-2 xs:grid-cols-3 gap-3">
      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
        <p class="text-xs font-medium text-[var(--text-muted)]">
          {{ $t("share-guess-count-title") }}
        </p>
        <p class="mt-1">
          <span class="font-mono-num text-xl font-bold">{{
            $t("share-guess-count-value", {
              value: state.statistics.last_guess_count,
            })
          }}</span>
          <span class="block text-[11px] font-mono-num text-[var(--text-muted)] mt-0.5">{{
            $t("share-guess-count-average", {
              value: (
                state.statistics.total_guess_count /
                state.statistics.clear_count
              ).toFixed(2),
            })
          }}</span>
        </p>
      </div>

      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
        <p class="text-xs font-medium text-[var(--text-muted)]">
          {{ $t("share-best-rank-title") }}
        </p>
        <p class="mt-1">
          <span class="font-mono-num text-xl font-bold">{{
            $t("share-best-rank-value", {
              value: state.statistics.last_best_guess.rank,
            })
          }}</span>
          <span class="block text-[11px] font-mono-num text-[var(--text-muted)] mt-0.5">{{
            $t("share-best-rank-similarity", {
              value: (
                state.statistics.last_best_guess.similarity * 100
              ).toFixed(2),
            })
          }}</span>
        </p>
      </div>

      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
        <p class="text-xs font-medium text-[var(--text-muted)]">
          {{ $t("share-streak-title") }}
        </p>
        <p class="mt-1">
          <span class="font-mono-num text-xl font-bold">{{
            $t("share-streak-value", {
              value: state.statistics.streak,
            })
          }}</span>
          <span class="block text-[11px] font-mono-num text-[var(--text-muted)] mt-0.5">{{
            $t("share-streak-best", {
              value: state.statistics.best_streak,
            })
          }}</span>
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <label class="inline-flex items-center text-xs text-[var(--text-secondary)] cursor-pointer" for="shareHideAnswer">
        <input
          v-model="is_hide_answer"
          class="h-4 w-4 mr-2 rounded border-[var(--border-strong)] text-[var(--accent)] cursor-pointer"
          type="checkbox"
          id="shareHideAnswer"
        />
        {{ $t("share-hide-answer-checkbox-label") }}
      </label>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="h-9 px-3.5 text-xs font-semibold text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-xl cursor-pointer transition-colors"
          @click="showRankList"
        >
          {{ $t("show-rank-list-button") }}
        </button>
        <button
          type="button"
          class="h-9 px-3.5 text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-xl cursor-pointer transition-colors"
          @click="copyToClipboard"
        >
          {{ $t("share-button") }}
        </button>
      </div>
    </div>

    <p v-if="statusNotice" class="text-xs font-semibold text-[var(--accent)] text-right">
      {{ statusNotice }}
    </p>
  </div>
</template>

<script setup lang="ts">
const state = useStore()

const is_hide_answer = ref(false)
const statusNotice = ref("")

function copyToClipboard() {
  const url = process.client
    ? window.location.href
    : useRuntimeConfig().public.frontendBase + useRoute().fullPath
  navigator.clipboard
    .writeText(
      fluent.format("share-clipboard-text", {
        puzzle_number: state.puzzle_number,
        guess_count: state.statistics.last_guess_count,
        best_rank: state.statistics.last_best_guess.rank,
        best_similarity: (
          state.statistics.last_best_guess.similarity * 100
        ).toFixed(2),
      }) +
        "\n" +
        url
    )
    .then(() => {
      statusNotice.value = fluent.format("share-clipboard-text-alert")
      setTimeout(() => {
        statusNotice.value = ""
      }, 3000)
    })
}

function showRankList() {
  useRouter().push(
    `/rank/${state.puzzle_number}/${utf8ToB64(
      state.statistics.last_correct_guess.name
    )}`
  )
}
</script>
