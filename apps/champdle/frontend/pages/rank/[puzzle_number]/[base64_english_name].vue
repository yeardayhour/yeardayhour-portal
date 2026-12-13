<template>
  <div>
    <MenuBar
      :subtitle="
        $t('champdle-rank-subtitle', { puzzle_number: String(puzzle_number) })
      "
    />
    <div
      v-if="error_message"
      class="mt-4 p-4 rounded-xl border border-[#FF3B30]/35 bg-[#FF3B30]/10 text-[#FF3B30] text-sm font-medium"
      role="alert"
    >
      <h3>{{ $t(error_message) }}</h3>
    </div>
    <ClientOnly>
      <GuessResult
        :guess_list="rank_data.guess_list"
        v-if="rank_data.guess_list.length > 0"
      />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { FetchError } from "ofetch"

const error_message = ref("")
const puzzle_number = ref<undefined | number>(undefined)
const english_name = ref<undefined | string>(undefined)
const rank_data = reactive<{
  guess_list: Array<GuessData>
}>({
  guess_list: [],
})

const route = useRoute()
if (
  typeof route.params.puzzle_number === "string" &&
  typeof route.params.base64_english_name === "string"
) {
  puzzle_number.value = parseInt(route.params.puzzle_number, 10)
  english_name.value = b64ToUtf8(route.params.base64_english_name)
  load_data().then()
} else {
  useRouter().push("/")
}

async function load_data() {
  error_message.value = ""
  try {
    const data = await apiRank(puzzle_number.value)
    if (data[0].name !== english_name.value) {
      error_message.value = "error-invalid-request"
      return
    }
    rank_data.guess_list = data.map((guess_result) => {
      return {
        index: null,
        name: guess_result.name,
        rank: guess_result.rank,
        similarity: guess_result.similarity,
        category_score: guess_result.category_score,
        stat_score: guess_result.stat_score,
        formula_detail: guess_result.formula_detail,
      }
    })
  } catch (e) {
    if (e instanceof FetchError) {
      error_message.value = "error-no-rank"
      return
    } else {
      error_message.value = "error-unknown"
      return
    }
  }
}
</script>
