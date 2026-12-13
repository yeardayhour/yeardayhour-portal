<template>
  <div class="min-h-screen flex flex-col">
    <div class="container max-w-3xl mx-auto px-4 sm:px-6 flex-1 pb-12">
      <slot />
    </div>
    <footer class="px-4 py-6 border-t border-[var(--border-hairline)] text-xs text-[var(--text-muted)] text-center">
      League of Legends © {{ new Date().getFullYear() }} Riot Games, Inc. Champdle isn’t endorsed by Riot Games and doesn’t reflect the views or opinions of Riot Games or anyone officially involved in producing or managing League of Legends.<br />
      No copyright or trademark infringement is intended in using League of Legends content on Champdle.
    </footer>
  </div>
</template>
