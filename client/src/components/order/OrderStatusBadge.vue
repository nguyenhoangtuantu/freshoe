<script setup>
import { computed } from 'vue'
import { ORDER_STATUS } from '@/composables/useFormat'

const props = defineProps({
  status: { type: String, required: true },
})

const meta = computed(
  () =>
    ORDER_STATUS[props.status] || {
      label: props.status,
      classes: 'bg-natural-white text-black',
    },
)
</script>

<template>
  <span
    class="inline-block rounded-full px-2 py-1 text-xs leading-4 font-medium tracking-wider whitespace-nowrap uppercase"
    :class="meta.classes"
  >
    {{ meta.label }}
  </span>
</template>
