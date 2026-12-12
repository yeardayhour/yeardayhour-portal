<template>
  <div 
    class="relative rounded-xl shadow-lg border border-slate-300 bg-white select-none transition-all duration-300 flex flex-col justify-between"
    :class="[
      sizeClass,
      isPlayable ? 'hover:-translate-y-4 hover:shadow-2xl hover:border-indigo-500 cursor-pointer' : '',
      isBack ? 'bg-gradient-to-br from-blue-700 to-indigo-900 border-indigo-900 border-4' : ''
    ]"
    @click="isPlayable && !isBack ? $emit('play', card) : null"
  >
    <template v-if="!isBack && card">
      <!-- Top Left -->
      <div class="absolute top-2 left-2 text-left" :class="textColor">
        <div class="font-bold text-lg leading-none">{{ displayRank }}</div>
        <div class="text-xl leading-none">{{ suitIcon }}</div>
      </div>
      
      <!-- Center (Big) -->
      <div class="absolute inset-0 flex flex-col items-center justify-center opacity-80" :class="textColor">
        <div v-if="card.suit === 'J'" class="text-4xl font-black rotate-[-15deg] tracking-tighter">
          JOKER
        </div>
        <div v-else class="text-6xl">{{ suitIcon }}</div>
      </div>

      <!-- Bottom Right -->
      <div class="absolute bottom-2 right-2 text-right rotate-180" :class="textColor">
        <div class="font-bold text-lg leading-none">{{ displayRank }}</div>
        <div class="text-xl leading-none">{{ suitIcon }}</div>
      </div>
    </template>
    
    <template v-else-if="isBack">
      <div class="absolute inset-0 flex items-center justify-center opacity-20">
        <div class="w-12 h-12 border-4 border-white rounded-full flex items-center justify-center">
          <div class="w-6 h-6 bg-white rotate-45"></div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Card } from '../composables/useSocket'

const props = withDefaults(defineProps<{
  card?: Card
  isBack?: boolean
  isPlayable?: boolean
  size?: 'sm' | 'md' | 'lg'
}>(), {
  isBack: false,
  isPlayable: false,
  size: 'md'
})

defineEmits(['play'])

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'w-16 h-24'
  if (props.size === 'md') return 'w-24 h-36'
  return 'w-32 h-48'
})

const textColor = computed(() => {
  if (!props.card) return 'text-slate-800'
  if (props.card.suit === 'H' || props.card.suit === 'D' || (props.card.suit === 'J' && props.card.rank === 'COLOR')) {
    return 'text-red-600'
  }
  return 'text-slate-900'
})

const suitIcon = computed(() => {
  if (!props.card) return ''
  switch (props.card.suit) {
    case 'S': return '♠'
    case 'H': return '♥'
    case 'D': return '♦'
    case 'C': return '♣'
    case 'J': return props.card.rank === 'COLOR' ? '🤡' : '🃏'
    default: return ''
  }
})

const displayRank = computed(() => {
  if (!props.card) return ''
  if (props.card.suit === 'J') return '★'
  return props.card.rank
})
</script>
