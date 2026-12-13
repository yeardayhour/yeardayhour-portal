<template>
  <div class="min-h-screen flex flex-col">
    <div class="container max-w-3xl mx-auto px-4 sm:px-6 flex-1 pb-12">
      <slot />
    </div>
    <footer class="px-4 py-6 border-t border-[var(--border-hairline)] text-xs text-[var(--text-muted)] text-center">
      Pokémon © 2002-{{ new Date().getFullYear() }} Pokémon. © 1995-{{
        new Date().getFullYear()
      }}
      Nintendo/Creatures Inc./GAME FREAK inc. TM, ® and Pokémon character names
      are trademarks of Nintendo.<br />
      No copyright or trademark infringement is intended in using Pokémon content
      on Pokémantle.
    </footer>
  </div>
</template>
