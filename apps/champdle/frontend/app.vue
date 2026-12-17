<template>
  <div class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
    <NuxtLayout name="default">
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

<script setup lang="ts">
import { trackRouter, useState as useGtagState } from "vue-gtag-next"

const config = useRuntimeConfig()
const colorMode = useColorMode()
api_server_base.value = config.apiServerBase
api_client_base.value = config.public.apiClientBase
sprite_base.value = config.public.spriteBase

const state = useStore()

state.locale = getLocale()
watchEffect(() => {
  if (state.locale) {
    state.changeLocale(state.locale)
  }
})

state.puzzle_number = todayPuzzleNumber()

const loaded_statistics = loadStatistics()
if (loaded_statistics !== null) {
  state.statistics = loaded_statistics
}

const loaded_api_data = loadApiData()
if (loaded_api_data !== null && loaded_api_data.champions) {
  state.api_data = loaded_api_data
  state.api_data.champions.forEach((champ: any) => {
    if (!champ.name_en && champ.name) champ.name_en = champ.name
    if (!champ.title_en && champ.title) champ.title_en = champ.title
  })
}

apiChampions().then((data) => {
  state.api_data.champions = data
  saveApiData(state.api_data)
})

const loaded_puzzle_number = loadPuzzleNumber()
if (loaded_puzzle_number === state.puzzle_number) {
  const loaded_guess_data_list = loadGuessDataList()
  if (loaded_guess_data_list !== null) {
    state.guess_data_list = loaded_guess_data_list
  }
}

onMounted(() => {
  try {
    const savedTheme = localStorage.getItem("portal-theme")
    if (savedTheme === "dark" || savedTheme === "light") {
      colorMode.preference = savedTheme
      document.documentElement.setAttribute("data-theme", savedTheme)
    }
  } catch (e) {}
})

const title = fluent.format("champdle")
const baseURL = useRuntimeConfig().app.baseURL || "/"
useHead({
  title: title,
  meta: [
    { name: "og:title", content: title },
    { name: "og:type", content: "website" },
    { name: "og:description", content: fluent.format("og-description") },
  ],
  link: [
    { rel: "preconnect", href: "https://cdn.jsdelivr.net", crossorigin: "" },
    {
      rel: "stylesheet",
      href: "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css",
    },
    { rel: "preconnect", href: "https://fonts.googleapis.com" },
    { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
    {
      rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
    },
    {
      rel: "icon",
      type: "image/svg+xml",
      href: `${baseURL}favicon.svg?v=2`,
    },
    {
      rel: "icon",
      type: "image/png",
      href: `${baseURL}favicon.png?v=2`,
    },
  ],
})

if (process.env.NODE_ENV === "production" && process.client) {
  const router = useRouter()
  trackRouter(router)
  const gtagState = useGtagState() as any
  if (gtagState && gtagState.property) {
    gtagState.property.value = {
      id: config.public.gtagId,
    }
  }
}
</script>
