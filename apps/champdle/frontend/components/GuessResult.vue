<template>
  <div class="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-input)]">
    <table class="w-full divide-y divide-[var(--border-hairline)] text-sm">
      <thead>
        <tr class="text-left whitespace-nowrap text-[var(--text-secondary)] text-xs">
          <th class="p-3" v-if="is_show_index">
            <button type="button" class="flex items-center w-full font-semibold" @click="changeSort('index')">
              {{ $t("guess-result-header-index") }}
              <ArrowIcon v-if="sort_key === 'index'" class="w-3.5 h-3.5 ml-1" :class="{ 'rotate-180': !is_sort_asc }" />
            </button>
          </th>
          <th class="p-3 pr-0"></th>
          <th class="p-3">
            <button type="button" class="flex items-center w-full font-semibold" @click="changeSort('name')">
              {{ $t("guess-result-header-name") }}
              <ArrowIcon v-if="sort_key === 'name'" class="w-3.5 h-3.5 ml-1" :class="{ 'rotate-180': !is_sort_asc }" />
            </button>
          </th>
          <th class="p-3">
            <button type="button" class="flex items-center w-full font-semibold" @click="changeSort('similarity')">
              {{ $t("guess-result-header-similarity") }}
              <ArrowIcon v-if="sort_key === 'similarity'" class="w-3.5 h-3.5 ml-1" :class="{ 'rotate-180': !is_sort_asc }" />
            </button>
          </th>
          <th class="hidden sm:table-cell p-3">
            <span class="font-semibold text-xs">{{ $t("guess-result-header-formula") }}</span>
          </th>
          <th class="p-3">
            <button type="button" class="flex items-center w-full font-semibold" @click="changeSort('rank')">
              {{ $t("guess-result-header-rank") }}
              <ArrowIcon v-if="sort_key === 'rank'" class="w-3.5 h-3.5 ml-1" :class="{ 'rotate-180': !is_sort_asc }" />
            </button>
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--border-hairline)]">
        <ClientOnly fallbackTag="tr">
          <GuessResultRow
            v-if="
              is_show_fixed_last &&
              is_fixed_last &&
              state.last_guess_data !== undefined
            "
            class="bg-[var(--bg-elevated)] font-medium"
            :guess_data="state.last_guess_data"
            :is_show_index="is_show_index"
          />
          <GuessResultRow
            v-for="guess_data in sortedGuessDataList"
            :guess_data="guess_data"
            :is_show_index="is_show_index"
            :key="guess_data.name"
          />
        </ClientOnly>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
const state = useStore()

const props = defineProps<{
  guess_list: Array<GuessData>
  is_show_index?: boolean
  is_show_fixed_last?: boolean
}>()

const is_sort_asc = ref(true)
const sort_key = ref("rank")
const is_fixed_last = ref(true)

const filteredGuessDataList = computed(() => {
  if (is_fixed_last.value && state.last_guess_data !== undefined) {
    return props.guess_list.filter(
      (v) => v.index !== state.last_guess_data.index
    )
  }
  return [...props.guess_list]
})

const sortedGuessDataList = computed(() => {
  return filteredGuessDataList.value.sort((a, b) => {
    const a_data =
      sort_key.value === "name"
        ? state.translateChampionName(a[sort_key.value], false)
        : a[sort_key.value]
    const b_data =
      sort_key.value === "name"
        ? state.translateChampionName(b[sort_key.value], false)
        : b[sort_key.value]
    const comp =
      typeof a_data === "string"
        ? (a_data || "").localeCompare(b_data || "")
        : a_data - b_data
    return is_sort_asc.value ? comp : -comp
  })
})

function changeSort(key: string) {
  is_fixed_last.value = false
  if (key === sort_key.value) {
    is_sort_asc.value = !is_sort_asc.value
    return
  }
  is_sort_asc.value = true
  sort_key.value = key
}

watch(
  () => state.last_guess_data,
  () => {
    is_fixed_last.value = true
  }
)
</script>
