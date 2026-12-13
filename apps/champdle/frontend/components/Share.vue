<template>
  <div
    class="p-5 bg-[var(--bg-input)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-2xl space-y-4"
  >
    <div>
      <p class="font-display text-lg font-bold">
        {{ $t("share-title", { puzzle_number: String(state.puzzle_number) }) }}
      </p>
      <p v-if="!is_hide_answer" class="text-sm font-semibold text-[var(--accent)] mt-1">
        {{
          $t("share-champion-name", {
            name: state.translateChampionName(
              state.statistics?.last_correct_guess?.name,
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
        <p class="mt-1 font-mono-num text-xl font-bold">
          {{ $t("share-guess-count-value", { value: String(guessCount) }) }}
        </p>
      </div>
      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
        <p class="text-xs font-medium text-[var(--text-muted)]">
          {{ $t("share-best-rank-title") }}
        </p>
        <p class="mt-1 font-mono-num text-xl font-bold">
          {{ $t("share-best-rank-value", { value: String(bestRank) }) }}
        </p>
      </div>
      <div class="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
        <p class="text-xs font-medium text-[var(--text-muted)]">
          {{ $t("share-worst-rank-title") }}
        </p>
        <p class="mt-1 font-mono-num text-xl font-bold text-[var(--danger)]">
          {{ $t("share-worst-rank-value", { value: String(worstRank) }) }}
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
          @click="copyToClipboard"
        >
          {{ $t("share-button") }}
        </button>

        <button
          type="button"
          class="h-9 px-3.5 text-xs font-semibold text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-xl cursor-pointer transition-colors"
          @click="showRankList"
        >
          {{ $t("show-rank-list-button") }}
        </button>

        <button
          v-if="isTodayPuzzle"
          type="button"
          class="h-9 px-3.5 text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-xl cursor-pointer transition-colors"
          @click="toggleRecordForm"
        >
          {{ isRecorded ? $t('share-recorded-button') : $t('share-record-button') }}
        </button>
      </div>
    </div>

    <p v-if="statusNotice" class="text-xs font-semibold text-[var(--accent)] text-right">
      {{ statusNotice }}
    </p>

    <div v-if="showForm && isTodayPuzzle" class="p-4 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-xl space-y-3">
      <h4 class="font-display font-bold text-sm text-[var(--text-primary)]">
        {{ $t('share-record-form-title') }}
      </h4>
      <p class="text-xs text-[var(--text-secondary)]">
        {{ $t('share-record-summary', { guessCount: String(guessCount), bestRank: String(bestRank), worstRank: String(worstRank) }) }}
      </p>

      <div class="flex items-center gap-2">
        <input
          v-model="nicknameInput"
          type="text"
          :placeholder="$t('share-nickname-placeholder')"
          class="flex-1 h-9 px-3 text-sm bg-[var(--bg-input)] border border-[var(--border-hairline)] rounded-xl focus:outline-none focus:border-[var(--accent)]"
          :disabled="isSubmitting || isRecorded"
        />
        <button
          type="button"
          @click="submitRecord"
          class="h-9 px-4 text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
          :disabled="isSubmitting || isRecorded"
        >
          {{ isSubmitting ? $t('share-saving') : (isRecorded ? $t('share-saved') : $t('share-save-button')) }}
        </button>
      </div>

      <div v-if="savedRecords.length > 0" class="pt-3 border-t border-[var(--border-hairline)]">
        <p class="text-xs font-semibold text-[var(--text-secondary)] mb-2">
          {{ $t('share-leaderboard-title', { count: String(savedRecords.length) }) }}
        </p>
        <div class="max-h-40 overflow-y-auto divide-y divide-[var(--border-hairline)] text-xs">
          <div v-for="(rec, idx) in savedRecords" :key="idx" class="py-1.5 flex justify-between items-center">
            <span class="font-semibold text-[var(--accent)]">
              #{{ idx + 1 }} {{ rec.nickname || $t('share-anonymous') }}
            </span>
            <span class="font-mono-num text-[var(--text-muted)]">
              {{ $t('share-leaderboard-item', { guesses: String(rec.guess_count), best: String(rec.best_rank), worst: String(rec.worst_rank) }) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const state = useStore()

const is_hide_answer = ref(false)
const showForm = ref(false)
const nicknameInput = ref("")
const isSubmitting = ref(false)
const isRecorded = ref(false)
const savedRecords = ref<any[]>([])
const statusNotice = ref("")

function showNotice(msg: string) {
  statusNotice.value = msg
  setTimeout(() => {
    if (statusNotice.value === msg) statusNotice.value = ""
  }, 3000)
}

const isTodayPuzzle = computed<boolean>(() => {
  return state.puzzle_number === todayPuzzleNumber()
})

const guessCount = computed<number>(() => {
  return state.statistics?.last_guess_count || state.guess_data_list?.length || 1
})

const bestRank = computed<number>(() => {
  if (state.statistics?.last_best_guess?.rank !== undefined) {
    return state.statistics.last_best_guess.rank
  }
  const nonCorrectRanks = (state.guess_data_list || [])
    .filter((g) => g.rank > 1)
    .map((g) => g.rank)

  return nonCorrectRanks.length > 0 ? Math.min(...nonCorrectRanks) : 1
})

const worstRank = computed<number>(() => {
  const ranks = (state.guess_data_list || []).map((g) => g.rank)
  return ranks.length > 0 ? Math.max(...ranks) : 1
})

onMounted(() => {
  if (process.client) {
    nicknameInput.value = localStorage.getItem("champdle_nickname") || "익명"
    const recordedPuzzles = JSON.parse(localStorage.getItem("champdle_recorded_puzzles") || "[]")
    if (recordedPuzzles.includes(state.puzzle_number)) {
      isRecorded.value = true
    }
  }
  loadRecords()
})

async function loadRecords() {
  try {
    const list = await apiGetRecords(state.puzzle_number)
    savedRecords.value = list || []
  } catch (e) {
    console.error("기록 로드 실패", e)
  }
}

function toggleRecordForm() {
  showForm.value = !showForm.value
  if (showForm.value) {
    loadRecords()
  }
}

async function submitRecord() {
  if (isRecorded.value || isSubmitting.value) return

  isSubmitting.value = true
  try {
    const nick = nicknameInput.value.trim() || "익명"
    if (process.client) {
      localStorage.setItem("champdle_nickname", nick)
    }

    await apiSaveRecord({
      nickname: nick,
      puzzle_number: state.puzzle_number,
      guess_count: guessCount.value,
      best_rank: bestRank.value,
      worst_rank: worstRank.value,
    })

    isRecorded.value = true
    if (process.client) {
      const recordedPuzzles = JSON.parse(localStorage.getItem("champdle_recorded_puzzles") || "[]")
      if (!recordedPuzzles.includes(state.puzzle_number)) {
        recordedPuzzles.push(state.puzzle_number)
        localStorage.setItem("champdle_recorded_puzzles", JSON.stringify(recordedPuzzles))
      }
    }

    showNotice(fluent.format("share-record-success-alert"))
    await loadRecords()
  } catch (err) {
    showNotice(fluent.format("share-record-error-alert"))
  } finally {
    isSubmitting.value = false
  }
}

function copyToClipboard() {
  const url = process.client
    ? window.location.href
    : useRuntimeConfig().public.frontendBase + useRoute().fullPath

  let textToCopy = ""
  try {
    textToCopy =
      fluent.format("share-clipboard-text", {
        puzzle_number: String(state.puzzle_number),
        guess_count: guessCount.value,
        best_rank: bestRank.value,
        best_similarity: (
          (state.statistics?.last_best_guess?.similarity || 1.0) * 100
        ).toFixed(2),
      }) +
      "\n" +
      url
  } catch (e) {
    textToCopy = `Champdle #${state.puzzle_number} 성공!\n${url}`
  }

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard
      .writeText(textToCopy)
      .then(() => {
        showNotice(fluent.format("share-clipboard-text-alert"))
      })
      .catch(() => {
        fallbackCopyTextToClipboard(textToCopy)
      })
  } else {
    fallbackCopyTextToClipboard(textToCopy)
  }
}

function fallbackCopyTextToClipboard(text: string) {
  const textArea = document.createElement("textarea")
  textArea.value = text
  textArea.style.top = "0"
  textArea.style.left = "0"
  textArea.style.position = "fixed"
  textArea.style.opacity = "0"
  document.body.appendChild(textArea)
  textArea.focus()
  textArea.select()
  try {
    const successful = document.execCommand("copy")
    if (successful) {
      showNotice(fluent.format("share-clipboard-text-alert"))
    }
  } catch (err) {}
  document.body.removeChild(textArea)
}

function showRankList() {
  const targetName =
    state.statistics?.last_correct_guess?.name ||
    state.statistics?.last_best_guess?.name ||
    ""
  if (targetName) {
    useRouter().push(
      `/rank/${state.puzzle_number}/${utf8ToB64(targetName)}`
    )
  } else {
    useRouter().push(`/rank/${state.puzzle_number}`)
  }
}
</script>
