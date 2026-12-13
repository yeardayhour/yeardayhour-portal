<template>
  <details class="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] overflow-hidden">
    <summary
      class="flex items-center justify-between p-4 cursor-pointer text-[var(--text-primary)] select-none"
    >
      <h5 class="font-display font-semibold text-sm sm:text-base">
        {{ title }}
      </h5>
      <svg
        class="flex-shrink-0 ml-2 w-4 h-4 text-[var(--text-muted)] transition duration-200 group-open:-rotate-180"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M19 9l-7 7-7-7"
        />
      </svg>
    </summary>
    <p class="px-4 pb-4 text-sm leading-relaxed text-[var(--text-secondary)] border-t border-[var(--border-hairline)] pt-3">
      <slot></slot>
    </p>
  </details>
</template>

<script setup lang="ts">
defineProps<{
  title: string
}>()
</script>
