<script setup>
const props = defineProps({
  currentPage: { type: Number, required: true },
  totalPages: { type: Number, required: true },
})

const emit = defineEmits(['update:currentPage'])

function goTo(page) {
  if (page >= 1 && page <= props.totalPages && page !== props.currentPage) {
    emit('update:currentPage', page)
  }
}

// Show at most 5 pages around the current one
function visiblePages() {
  const pages = []
  const start = Math.max(1, props.currentPage - 2)
  const end = Math.min(props.totalPages, props.currentPage + 2)
  for (let i = start; i <= end; i++) pages.push(i)
  return pages
}
</script>

<template>
  <nav v-if="totalPages > 1" class="mt-10 flex items-center justify-center gap-2">
    <button
      type="button"
      class="btn btn-icon-black size-9"
      :disabled="currentPage <= 1"
      aria-label="Previous page"
      @click="goTo(currentPage - 1)"
    >
      <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
    </button>

    <button
      v-for="p in visiblePages()"
      :key="p"
      type="button"
      class="btn size-9 !px-0"
      :class="p === currentPage ? 'btn-secondary' : 'btn-outline-black'"
      :aria-current="p === currentPage ? 'page' : undefined"
      @click="goTo(p)"
    >
      {{ p }}
    </button>

    <button
      type="button"
      class="btn btn-icon-black size-9"
      :disabled="currentPage >= totalPages"
      aria-label="Next page"
      @click="goTo(currentPage + 1)"
    >
      <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </button>
  </nav>
</template>
