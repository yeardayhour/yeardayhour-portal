<template>
  <div>
    <MenuBar
      :subtitle="
        $t('champdle-index-subtitle', { puzzle_number: String(state.puzzle_number) })
      "
    />

    <div class="switch-console-frame mb-10">
      <div class="joycon-rail joycon-left" aria-hidden="true"></div>
      <div class="p-5 sm:p-7 space-y-5">
        <p class="text-sm text-[var(--text-secondary)] text-center">
          {{ $t('og-description') }}
        </p>

        <ClientOnly>
          <Share v-if="isFinished" />
        </ClientOnly>

        <GuessInput />

        <ClientOnly>
          <GuessResult
            :guess_list="state.guess_data_list"
            :is_show_index="true"
            :is_show_fixed_last="true"
            v-if="state.guess_data_list.length > 0"
          />
        </ClientOnly>
      </div>
      <div class="joycon-rail joycon-right" aria-hidden="true"></div>
    </div>

    <Faq class="mt-12" />
  </div>
</template>

<script setup lang="ts">
const state = useStore()
const isFinished = computed(
  () => state.guess_data_list.find((v) => v.rank === 1) !== undefined
)
</script>
