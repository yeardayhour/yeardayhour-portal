import { defineNuxtConfig } from 'nuxt/config'
import fluentPlugin from "rollup-plugin-fluent-vue"

// https://v3.nuxtjs.org/api/configuration/nuxt.config
export default defineNuxtConfig({
  app: {
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    head: {
      title: 'Champdle · yeardayhour',
      meta: [
        { name: 'description', content: '매일 새로운 리그 오브 레전드 챔피언을 속성 단서로 추리해 맞추는 데일리 퍼즐' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'yeardayhour' },
        { property: 'og:url', content: 'https://yeardayhour.duckdns.org/champdle/' },
        { property: 'og:title', content: 'Champdle · 데일리 LoL 챔피언 추리' },
        { property: 'og:description', content: '매일 새로운 리그 오브 레전드 챔피언을 속성 단서로 추리해 맞추는 데일리 퍼즐' },
        { property: 'og:image', content: 'https://yeardayhour.duckdns.org/og/champdle.png' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'Champdle · 데일리 LoL 챔피언 추리' },
        { name: 'twitter:description', content: '매일 새로운 리그 오브 레전드 챔피언 추리 게임' },
        { name: 'twitter:image', content: 'https://yeardayhour.duckdns.org/og/champdle.png' },
      ],
    },
  },
  modules: ["@nuxtjs/tailwindcss", "@nuxtjs/color-mode", "@pinia/nuxt"],
  typescript: {
    shim: false,
  },
  routeRules: {
    '/languages': { proxy: 'http://localhost:8000/languages' },
    '/champions': { proxy: 'http://localhost:8000/champions' },
    '/champion_name_map/**': { proxy: 'http://localhost:8000/champion_name_map/**' },
    '/rank/**': { proxy: 'http://localhost:8000/rank/**' },
    '/guess/**': { proxy: 'http://localhost:8000/guess/**' },
  },
  runtimeConfig: {
    apiServerBase: process.env.LOLMANTLE_API_SERVER_BASE || "http://localhost:8000",
    public: {
      frontendBase: process.env.LOLMANTLE_FRONTEND_BASE || "http://localhost:3000",
      apiClientBase: process.env.LOLMANTLE_API_CLIENT_BASE || "",
      spriteBase: process.env.LOLMANTLE_SPRITE_BASE || "http://localhost:8001",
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
