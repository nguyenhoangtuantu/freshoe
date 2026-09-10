<script setup>
import { computed } from 'vue'

/**
 * allbirds' product card: a white rounded-2xl tile on the natural-white
 * field. Square image bleeds into the top corners, the text block sits in
 * p-2.5 / sm:p-4 with a 10px stack gap, and every label is 12px medium
 * uppercase with wide tracking (the colourway line is the one exception —
 * regular weight, sentence case).
 */
const props = defineProps({
  product: { type: Object, required: true },
})

const mainImage = computed(() => props.product.images?.[0]?.url || '')
const hoverImage = computed(() => props.product.images?.[1]?.url || '')

const isOnSale = computed(() => {
  if (typeof props.product.isOnSale === 'boolean') return props.product.isOnSale
  const compare = Number(props.product.compareAtPrice)
  const price = Number(props.product.price)
  return Boolean(compare && compare > price)
})

const discountPercent = computed(() => {
  const given = Number(props.product.discountPercent)
  if (given > 0) return Math.round(given)
  if (!isOnSale.value) return 0
  const compare = Number(props.product.compareAtPrice)
  const price = Number(props.product.price)
  if (!compare || compare <= price) return 0
  return Math.round((1 - price / compare) * 100)
})

const categoryName = computed(() => {
  const c = props.product.category
  if (c && typeof c === 'object' && c.name) return c.name
  if (typeof c === 'string') return c
  return ''
})

const badge = computed(() => {
  if (isOnSale.value) return discountPercent.value > 0 ? `${discountPercent.value}% off` : 'Sale'
  if (props.product.isFeatured || props.product.isNew) return 'New'
  return ''
})

function formatPrice(val) {
  const num = Number(val)
  if (Number.isNaN(num)) return '0'
  return num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)
}
</script>

<template>
  <RouterLink
    :to="`/product/${product.handle}`"
    class="group relative flex h-full flex-col rounded-2xl bg-white transition-all duration-300 ease-[var(--ease-sine-in-out)] hover:shadow-[0_4px_20px_-4px_rgb(0_0_0/0.12)]"
  >
    <!-- Badge row -->
    <div
      v-if="badge"
      class="absolute top-2.5 right-2.5 left-2.5 z-20 flex items-center justify-between md:top-5 md:right-5 md:left-5"
    >
      <span class="rounded-full bg-natural-white p-2 text-xs/none font-medium tracking-wider text-black uppercase">
        {{ badge }}
      </span>
    </div>

    <!-- Image -->
    <div class="relative z-10 aspect-square">
      <div class="absolute inset-0 overflow-hidden rounded-t-2xl">
        <img
          v-if="mainImage"
          :src="mainImage"
          :alt="product.title"
          loading="lazy"
          class="size-full object-cover transition-opacity duration-500 ease-[var(--ease-sine-in-out)]"
          :class="hoverImage ? 'group-hover:opacity-0' : ''"
        />
        <div v-else class="flex size-full items-center justify-center bg-natural-white-25 text-xs tracking-wider text-light-charcoal uppercase">
          No Image
        </div>
        <img
          v-if="hoverImage"
          :src="hoverImage"
          :alt="product.title"
          loading="lazy"
          class="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 ease-[var(--ease-sine-in-out)] group-hover:opacity-100"
        />
      </div>
    </div>

    <!-- Info -->
    <div class="mt-auto flex flex-col gap-2.5 justify-self-end p-2.5 sm:p-4">
      <div class="flex h-full flex-col gap-1">
        <p class="font-sans text-xs font-medium tracking-wider uppercase md:truncate md:overflow-hidden md:text-sm md:text-ellipsis">
          {{ product.title }}
        </p>
        <p class="min-h-[1.5em] truncate text-xs tracking-wider text-ellipsis md:text-sm">
          {{ categoryName }}
        </p>
        <p class="flex items-center gap-1.5 font-sans text-xs font-medium tracking-wider uppercase md:text-sm">
          <span :class="isOnSale ? 'text-red' : ''">${{ formatPrice(product.price) }}</span>
          <span v-if="isOnSale" class="font-normal text-light-charcoal line-through">
            ${{ formatPrice(product.compareAtPrice) }}
          </span>
        </p>
      </div>
    </div>
  </RouterLink>
</template>
