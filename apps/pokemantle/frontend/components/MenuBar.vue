<template>
  <header class="py-4 mb-4 border-b border-[var(--border-hairline)]">
    <nav class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <a
          href="/"
          class="font-display font-bold text-[15px] text-[var(--text-primary)] no-underline whitespace-nowrap"
        >
          ← yeardayhour
        </a>
        <span class="text-[var(--text-muted)]" aria-hidden="true">·</span>
        <NuxtLink to="/" class="font-display font-bold text-base text-[var(--text-primary)] no-underline">
          {{ title }}
        </NuxtLink>
        <span
          v-if="subtitle"
          class="font-mono-num text-xs font-semibold text-[var(--text-muted)]"
        >
          {{ subtitle }}
        </span>
      </div>

      <div class="inline-flex items-center flex-wrap gap-2">
        <div class="flex items-center gap-1.5 bg-[var(--bg-elevated)] px-2.5 h-[34px] rounded-xl border border-[var(--border-hairline)] text-xs">
          <span class="text-[var(--text-muted)]">📅</span>
          <input
            type="date"
            v-model="selectedDate"
            @change="onDateChange"
            title="날짜 선택하여 포켓몬 변경"
            class="bg-transparent border-0 p-0 text-xs font-mono-num text-[var(--text-primary)] cursor-pointer w-28 focus:ring-0"
          />
        </div>

        <select
          v-model="state.locale"
          class="h-[34px] rounded-xl px-2.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-medium cursor-pointer focus:border-[var(--accent)] focus:ring-0"
        >
          <option v-for="(_, locale) in fluentBundles" :value="locale" :key="locale">
            {{ $t("language-locale-" + locale) }}
          </option>
        </select>

        <button
          type="button"
          class="theme-switch"
          role="switch"
          :aria-checked="$colorMode.value === 'dark'"
          aria-label="라이트/다크 테마 전환"
          @click="toggleTheme"
        >
          <span class="theme-switch-track">
            <span class="theme-switch-thumb">
              <SunIcon v-if="$colorMode.value === 'light'" class="w-3 h-3" />
              <MoonIcon v-else class="w-3 h-3" />
            </span>
          </span>
          <span class="text-xs font-semibold">{{ $colorMode.value === 'dark' ? '다크' : '라이트' }}</span>
        </button>
      </div>
    </nav>
  </header>
</template>

<script setup lang="ts">
import { fluentBundles } from "#imports"

const state = useStore()
const colorMode = useColorMode()
const selectedDate = ref("")

onMounted(() => {
  selectedDate.value = puzzleNumberToDateString(state.puzzle_number)
})

watch(() => state.puzzle_number, (newVal) => {
  selectedDate.value = puzzleNumberToDateString(newVal)
})

const toggleTheme = () => {
  const next = colorMode.value === "dark" ? "light" : "dark"
  colorMode.preference = next
  if (process.client) {
    document.documentElement.setAttribute("data-theme", next)
    try {
      localStorage.setItem("portal-theme", next)
    } catch (e) {}
  }
}

const onDateChange = () => {
  if (selectedDate.value) {
    const targetPuzzle = dateToPuzzleNumber(selectedDate.value)
    window.location.href = `?puzzle=${targetPuzzle}`
  }
}

defineProps({
  title: {
    type: String,
    default: fluent.format("pokemantle"),
  },
  subtitle: {
    type: String,
  },
})
</script>
