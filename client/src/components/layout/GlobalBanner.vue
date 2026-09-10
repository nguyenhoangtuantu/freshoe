<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

/**
 * allbirds' global banner: a solid #212121 strip pinned above the header,
 * cycling short announcements with chevron controls on either edge.
 * No dismiss button — the bar is permanent.
 */
const messages = [
  'Free ground shipping on orders over $100',
  'Free returns and exchanges within 30 days',
  'Carbon footprint printed on every product',
]

const index = ref(0)
let timer = null

function go(step) {
  index.value = (index.value + step + messages.length) % messages.length
  restart()
}

function restart() {
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    index.value = (index.value + 1) % messages.length
  }, 5000)
}

onMounted(restart)
onUnmounted(() => timer && clearInterval(timer))
</script>

<template>
  <section
    class="relative z-[var(--z-global-banner)] bg-black text-white"
    role="region"
    aria-label="Announcement"
  >
    <div class="relative flex items-center justify-center px-8 py-2">
      <button
        type="button"
        class="absolute top-1/2 left-0 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center text-current"
        aria-label="Previous announcement"
        @click="go(-1)"
      >
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      <Transition name="ab-fade" mode="out-in">
        <p
          :key="index"
          class="text-center text-[10px] tracking-wider md:text-xs"
          aria-live="polite"
        >
          {{ messages[index] }}
        </p>
      </Transition>

      <button
        type="button"
        class="absolute top-1/2 right-0 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center text-current"
        aria-label="Next announcement"
        @click="go(1)"
      >
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  </section>
</template>

<style scoped>
.ab-fade-enter-active,
.ab-fade-leave-active {
  transition: opacity 0.4s var(--ease-sine-in-out);
}
.ab-fade-enter-from,
.ab-fade-leave-to {
  opacity: 0;
}
</style>
