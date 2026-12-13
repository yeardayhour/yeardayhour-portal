<template>
  <div class="space-y-3">
    <div
      v-if="error_message"
      class="p-3.5 text-[var(--danger)] border border-[rgba(217,45,32,0.28)] bg-[rgba(217,45,32,0.08)] rounded-xl"
      role="alert"
    >
      <h3 class="text-xs sm:text-sm font-semibold">{{ $t(error_message) }}</h3>
    </div>

    <div class="flex items-center justify-center w-full gap-2">
      <div class="flex-1 min-w-0 relative">
        <input
          v-t:guess-input-input
          type="text"
          class="w-full h-11 px-3.5 box-border bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-xl text-sm focus:outline-none focus:border-[var(--accent)] focus:ring-0"
          :value="name"
          ref="nameInput"
          @input="debouncedNameInput"
          @keydown.enter="guess"
          @keydown.down.prevent="focusNextAutocompleteButton"
          @focus="focusedAutocompleteItemIndex = null"
          @focusout="unfocusInput"
        />
        <ul
          v-if="!isCloseAutocomplete && fuzzyChampionNameMap.length > 0"
          class="absolute z-20 mt-1.5 w-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] shadow-lg max-h-56 rounded-xl overflow-auto focus:outline-none text-sm"
        >
          <li
            v-for="(name_item, index) in fuzzyChampionNameMap"
            :key="name_item.english_name"
            class="text-[var(--text-primary)] relative"
          >
            <div
              class="w-full h-full px-3.5 py-2.5 text-left cursor-pointer hover:bg-[var(--bg-subtle)] focus:outline-none focus:bg-[var(--accent-soft)]"
              ref="autocompleteButtons"
              :data-index="index"
              tabindex="0"
              @focus="focusedAutocompleteItemIndex = index"
              @keydown.down.prevent="focusNextAutocompleteButton"
              @keydown.up.prevent="focusPrevAutocompleteButton"
              @keydown.enter.prevent="autocompleteItemClicked(name_item)"
              @keydown.escape.prevent="nameInput?.focus()"
              @focusout="unfocusInput"
              @click="autocompleteItemClicked(name_item)"
            >
              <span class="block truncate font-medium">{{ name_item.local_name }}</span>
            </div>
          </li>
        </ul>
      </div>

      <button
        type="button"
        v-t:guess-input-button
        class="inline-flex items-center justify-center flex-shrink-0 h-11 px-5 font-semibold text-sm text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-xl transition-colors cursor-pointer focus:outline-none"
        @click="guess"
      ></button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { FetchError } from "ofetch"
import _ from "lodash"

const state = useStore()

const name = ref("")
const error_message = ref("")
const nameInput = ref<HTMLInputElement | null>(null)
const isCloseAutocomplete = ref(false)
const focusedAutocompleteItemIndex = ref<number | null>(null)
const autocompleteButtons = ref<HTMLButtonElement[]>([])

async function guess() {
  nameInput.value?.focus()
  const trimmed_name = name.value.trim()
  if (trimmed_name === "") {
    name.value = ""
    return
  }
  error_message.value = ""
  try {
    const eng_name = state.translateChampionName(trimmed_name, true)
    if (eng_name === undefined) {
      error_message.value = "error-no-such-champion"
      name.value = ""
      return
    }
    const data = await apiGuess(state.puzzle_number, eng_name)
    state.last_guess_data = state.addGuessResult(data)
    name.value = ""
    updateStatistics()
  } catch (e) {
    if (e instanceof FetchError) {
      error_message.value = "error-no-such-champion"
      name.value = ""
      return
    } else {
      error_message.value = "error-unknown"
      name.value = ""
      return
    }
  }
}

const fuzzyChampionNameMap = computed(() => {
  const text = name.value.trim().normalize("NFD")
  if (text.length < 1) {
    return []
  }
  const searcher = nameSearcher(text)
  const result: LocalName[] = _.keys(state.api_data.champion_local_name_map)
    .filter((local_name) => {
      return searcher.test(local_name.normalize("NFD"))
    })
    .map((local_name) => {
      const english_name = state.translateChampionName(local_name, true)
      return {
        english_name: english_name,
        local_name: state.translateChampionName(english_name, false),
      }
    })
  return result
})

function nameSearcher(text: string) {
  const pattern = text.toLowerCase().split("").map(escapeRegExp).join("")
  return new RegExp(pattern)
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

const debouncedNameInput = _.debounce((event) => {
  name.value = (event.target as HTMLTextAreaElement).value
  isCloseAutocomplete.value = false
})

function autocompleteItemClicked(name_item: LocalName) {
  name.value = name_item.local_name
  isCloseAutocomplete.value = true
  nameInput.value?.focus()
}

function updateStatistics() {
  if (
    state.last_guess_data?.rank === 1 &&
    state.statistics.last_puzzle_number !== state.puzzle_number
  ) {
    state.statistics.clear_count += 1
    state.statistics.last_guess_count = state.guess_data_list.length
    state.statistics.total_guess_count += state.statistics.last_guess_count
    const sortedGuesses = state.guess_data_list.sort((a, b) => a.rank - b.rank)
    const correct_guess = sortedGuesses[0]
    const best_guess =
      sortedGuesses.length > 1
        ? sortedGuesses.sort((a, b) => a.rank - b.rank)[1]
        : correct_guess
    state.statistics.last_best_guess = Object.assign({}, best_guess)
    state.statistics.last_correct_guess = Object.assign({}, correct_guess)
    if (state.statistics.last_puzzle_number === getYesterdayPuzzleNumber(state.puzzle_number)) {
      state.statistics.streak += 1
    } else {
      state.statistics.streak = 1
    }
    if (state.statistics.streak > state.statistics.best_streak) {
      state.statistics.best_streak = state.statistics.streak
    }
    state.statistics.last_puzzle_number = state.puzzle_number
    saveStatistics(state.statistics)
  }
}

function getAutocompleteButton(index: number): HTMLButtonElement | undefined {
  return autocompleteButtons.value.find(
    (v) => parseInt(v.dataset.index || "-1", 10) === index
  )
}

function focusNextAutocompleteButton() {
  if (focusedAutocompleteItemIndex.value === null) {
    getAutocompleteButton(0)?.focus()
  } else {
    getAutocompleteButton(focusedAutocompleteItemIndex.value + 1)?.focus()
  }
}

function focusPrevAutocompleteButton() {
  if (focusedAutocompleteItemIndex.value === 0) {
    nameInput.value?.focus()
  } else if (focusedAutocompleteItemIndex.value !== null) {
    getAutocompleteButton(focusedAutocompleteItemIndex.value - 1)?.focus()
  }
}

function unfocusInput(event: FocusEvent) {
  if (event.relatedTarget === nameInput.value) {
    return
  }
  if (
    autocompleteButtons.value.find((v) => v === event.relatedTarget) !==
    undefined
  ) {
    return
  }
  isCloseAutocomplete.value = true
  focusedAutocompleteItemIndex.value = null
}
</script>
