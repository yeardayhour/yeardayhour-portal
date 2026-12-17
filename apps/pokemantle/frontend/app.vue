<template>
  <div class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
    <NuxtLayout name="default">
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

<script setup lang="ts">
import { trackRouter, useState } from "vue-gtag-next"

const config = useRuntimeConfig()
const colorMode = useColorMode()
api_server_base.value = config.apiServerBase
api_client_base.value = config.public.apiClientBase
sprite_base.value = config.public.spriteBase

const state = useStore()

state.locale = getLocale()
watchEffect(async () => {
  state.changeLocale(state.locale)
})

state.puzzle_number = todayPuzzleNumber()

const loaded_statistics = loadStatistics()
if (loaded_statistics !== null) {
  state.statistics = loaded_statistics
}

const loaded_api_data = loadApiData()
if (loaded_api_data !== null) {
  state.api_data = loaded_api_data
}

apiPokemons().then((data) => {
  state.api_data.pokemons = data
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

const title = fluent.format("pokemantle")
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
      href: `${baseURL}favicon.svg`,
    },
    {
      rel: "icon",
      type: "image/png",
      href: `${baseURL}favicon.png`,
    },
  ],
})

if (process.env.NODE_ENV === "production" && process.client) {
  const router = useRouter()
  trackRouter(router)
  useState().property.value = {
    id: config.public.gtagId,
  }
}
</script>
