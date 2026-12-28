import { defineNuxtConfig } from 'nuxt/config'
import fluentPlugin from "rollup-plugin-fluent-vue"

// https://v3.nuxtjs.org/api/configuration/nuxt.config
export default defineNuxtConfig({
  app: {
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    head: {
      title: 'Pokémantle · yeardayhour',
      meta: [
        { name: 'description', content: '타입·세대·특성 힌트와 유사도를 단서로 오늘의 포켓몬을 찾아내는 데일리 게임' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'yeardayhour' },
        { property: 'og:url', content: 'https://yeardayhour.duckdns.org/pokemantle/' },
        { property: 'og:title', content: 'Pokémantle · 데일리 포켓몬 추리' },
        { property: 'og:description', content: '타입·세대·특성 힌트와 유사도를 단서로 오늘의 포켓몬을 찾아내는 데일리 게임' },
        { property: 'og:image', content: 'https://yeardayhour.duckdns.org/og/pokemantle.png' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'Pokémantle · 데일리 포켓몬 추리' },
        { name: 'twitter:description', content: '힌트와 유사도로 오늘의 포켓몬을 맞추는 데일리 게임' },
        { name: 'twitter:image', content: 'https://yeardayhour.duckdns.org/og/pokemantle.png' },
      ],
    },
  },
  modules: ["@nuxtjs/tailwindcss", "@nuxtjs/color-mode", "@pinia/nuxt"],
  typescript: {
    shim: false,
  },
  routeRules: {
    '/languages': { proxy: 'http://localhost:8000/languages' },
    '/pokemons': { proxy: 'http://localhost:8000/pokemons' },
    '/pokemon_name_map/**': { proxy: 'http://localhost:8000/pokemon_name_map/**' },
    '/rank/**': { proxy: 'http://localhost:8000/rank/**' },
    '/guess/**': { proxy: 'http://localhost:8000/guess/**' },
  },
  runtimeConfig: {
    apiServerBase: process.env.POKEMANTLE_API_SERVER_BASE || "http://localhost:8000",
    public: {
      frontendBase: process.env.POKEMANTLE_FRONTEND_BASE || "http://localhost:3000",
      apiClientBase: process.env.POKEMANTLE_API_CLIENT_BASE || "",
      spriteBase: process.env.POKEMANTLE_SPRITE_BASE || "http://localhost:8001",
      gtagId: "GA_MEASUREMENT_ID",
    },
  },
  colorMode: {
    classSuffix: "",
  },
  vite: {
    plugins: [fluentPlugin()],
    server: {
      hmr: {
        protocol: "ws", // TODO: parse from env var
        port: 50443,
        clientPort: 50443,
      },
    },
  },
})
