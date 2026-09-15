<script setup>
import { ref, computed, onMounted } from 'vue'
import api from '@/composables/useApi'
import ProductCard from '@/components/product/ProductCard.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import heroDesktop from '@/assets/banners/26Q1_DasherNZ_Site_Homepage_Hero_Desktop_16x9-3.webp'
import heroMobile from '@/assets/banners/26Q1_DasherNZ_Site_Homepage_Hero_Mobile_9x16_2.webp'
import promoTravel from '@/assets/banners/promo-summer-travel.webp'
import promoArrivals from '@/assets/banners/promo-new-arrivals.webp'
import promoColors from '@/assets/banners/promo-fresh-colors.webp'

/**
 * Homepage laid out on allbirds' three-module rhythm:
 *   1. full-bleed hero  — m-2.5, rounded, mono eyebrow / 24px h1 / pill CTAs
 *      pinned to the bottom-right of the frame
 *   2. category row     — aspect-[0.77] tiles at radius 20px, 10px gutters,
 *      title rendered as an outline-white pill, CTAs revealed on hover
 *   3. product carousel — mono uppercase tab rule, round icon nav buttons,
 *      300px slides with a 10px gutter
 */
const featuredProducts = ref([])
const categories = ref([])
const loading = ref(true)
const track = ref(null)

onMounted(async () => {
  try {
    const [productsRes, categoriesRes] = await Promise.all([
      api.get('/products', { params: { featured: true, limit: 12 } }),
      api.get('/categories'),
    ])
    featuredProducts.value = productsRes.data.products || []
    categories.value = categoriesRes.data.categories || []
  } catch (err) {
    console.error('Failed to load homepage data:', err)
  } finally {
    loading.value = false
  }
})

const colorPalette = [
  'var(--color-slate-blue)',
  'var(--color-charcoal-tile)',
  'var(--color-taupe)',
  'var(--color-sage-green)',
]

const tiles = computed(() =>
  categories.value.slice(0, 4).map((cat, i) => ({
    ...cat,
    image: cat.imageUrl || featuredProducts.value[i + 1]?.images?.[0]?.url || '',
    color: colorPalette[i] || 'var(--color-khaki)',
  })),
)

function scrollTrack(dir) {
  const el = track.value
  if (!el) return
  el.scrollBy({ left: dir * 310, behavior: 'smooth' })
}
</script>

<template>
  <div>
    <!-- ===== 1. FULL-BLEED HERO ===== -->
    <section
      class="relative m-2.5 flex min-h-[520px] overflow-hidden rounded bg-khaki text-white md:min-h-[640px]"
      style="height: calc(100svh - 5.5rem)"
    >
      <!-- Dasher NZ campaign banner. The hero fills the viewport height, so the
           art follows the viewport's shape: 16:9 for landscape, 9:16 for portrait -->
      <picture class="pointer-events-none absolute inset-0">
        <source media="(orientation: landscape)" :srcset="heroDesktop" />
        <img
          :src="heroMobile"
          alt="Dasher NZ sneakers on a city sidewalk"
          fetchpriority="high"
          class="size-full object-cover"
        />
      </picture>
      <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent md:bg-gradient-to-tl md:from-black/45 md:via-transparent md:to-transparent"></div>

      <div
        class="pointer-events-none absolute inset-0 flex size-full flex-col items-start justify-end p-5 pt-16 text-left md:flex-row md:justify-end md:items-end md:p-14 md:text-right"
      >
        <p class="relative z-[var(--z-content)] mb-2 font-mono text-xs/5 font-medium tracking-widest uppercase">
          The New Arrivals Collection
        </p>
        <h1 class="relative z-[var(--z-content)] mb-6 font-serif text-3xl/8 tracking-wide md:text-4xl/8">
          Wildly Comfortable. Super Natural.
        </h1>
        <div class="pointer-events-auto relative z-[var(--z-content)] grid grid-cols-2 gap-2">
          <RouterLink to="/collection/mens" class="btn btn-primary">Shop Men</RouterLink>
          <RouterLink to="/collection/womens" class="btn btn-primary">Shop Women</RouterLink>
        </div>
      </div>
    </section>

    <!-- ===== 2. CATEGORY ROW ===== -->
    <section v-if="tiles.length" class="relative overflow-hidden p-2.5 text-white">
      <ul class="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <li
          v-for="(tile, idx) in tiles"
          :key="tile.id"
          class="group/tile relative aspect-[0.77] overflow-hidden rounded-[var(--radius)] transition-[border-radius] duration-700 ease-[var(--ease-sine-in-out)] hover:rounded-[999px]"
          :style="`background-color: ${tile.color}`"
        >
          <img
                v-if="tile.image"
                :src="tile.image"
                :alt="tile.name"
                loading="lazy"
                class="size-full object-cover transition-transform duration-700 ease-[var(--ease-sine-in-out)] group-hover/tile:scale-105"
              />
              <div class="pointer-events-none absolute inset-0 z-10 bg-black/15 group-hover/tile:bg-earth-overlay"></div>

          <span class="absolute inset-0 z-20 m-auto flex h-fit w-fit flex-col items-center justify-center gap-2">
            <span
              class="btn btn-outline-white pointer-events-none transition-transform duration-500 ease-[var(--ease-sine-in-out)] group-hover/tile:-translate-y-2"
            >
              {{ tile.name }}
            </span>
            <span
              class="m-auto flex flex-col items-center justify-center gap-2 opacity-0 transition-opacity duration-500 ease-[var(--ease-sine-in-out)] group-hover/tile:opacity-100"
            >
              <RouterLink
                :to="`/collection?category=${tile.slug}&gender=mens`"
                class="btn btn-outline-white w-full"
              >
                Shop Men
              </RouterLink>
              <RouterLink
                :to="`/collection?category=${tile.slug}&gender=womens`"
                class="btn btn-outline-white w-full"
              >
                Shop Women
              </RouterLink>
            </span>
          </span>
        </li>
      </ul>
    </section>

    <!-- ===== 3. PRODUCT CAROUSEL ===== -->
    <section class="relative my-10">
      <div class="mb-6 flex items-center justify-between">
        <div class="scrollbar-hidden relative flex items-center justify-start gap-5 overflow-x-auto scroll-smooth px-5 md:gap-10">
          <span class="border-b-2 border-black font-mono text-sm font-medium tracking-wider whitespace-nowrap uppercase md:text-base">
            Best Sellers
          </span>
          <RouterLink
            to="/collection"
            class="border-b-2 border-transparent font-mono text-sm tracking-wider whitespace-nowrap uppercase transition-colors duration-300 hover:border-black md:text-base"
          >
            Shop All
          </RouterLink>
        </div>

        <div class="mr-10 hidden items-center justify-end gap-2.5 md:flex">
          <button type="button" class="btn btn-icon-black size-10" title="Previous Product" @click="scrollTrack(-1)">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <button type="button" class="btn btn-icon-black size-10" title="Next Product" @click="scrollTrack(1)">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      <LoadingSpinner v-if="loading" />

      <div
        v-else
        ref="track"
        class="scrollbar-hidden flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth px-2.5"
      >
        <div
          v-for="product in featuredProducts"
          :key="product.id"
          class="w-[calc(50%-0.3125rem)] shrink-0 snap-start md:w-[300px]"
        >
          <ProductCard :product="product" />
        </div>
      </div>
    </section>

    <!-- ===== 4. PROMOTIONAL BANNERS (allbirds-style 3-up) ===== -->
    <section class="grid grid-cols-1 gap-2.5 px-2.5 md:grid-cols-3">
      <!-- Card 1: Summer Travel Essentials -->
      <div class="group/promo relative aspect-[0.77] overflow-hidden rounded-[var(--radius)] bg-khaki text-white md:aspect-auto md:min-h-[560px]">
        <img
          :src="promoTravel"
          alt="Summer Travel Essentials"
          loading="lazy"
          class="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[var(--ease-sine-in-out)] group-hover/promo:scale-105"
        />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent"></div>
        <div class="absolute inset-0 flex flex-col justify-between p-6">
          <div></div>
          <div>
            <h2 class="mb-6 font-serif text-2xl leading-tight tracking-wide md:text-3xl">
              Summer Travel Essentials
            </h2>
            <div class="grid grid-cols-2 gap-2">
              <RouterLink to="/collection?gender=mens" class="btn btn-outline-white">Shop Men</RouterLink>
              <RouterLink to="/collection?gender=womens" class="btn btn-outline-white">Shop Women</RouterLink>
            </div>
          </div>
        </div>
      </div>

      <!-- Card 2: New Arrivals -->
      <div class="group/promo relative aspect-[0.77] overflow-hidden rounded-[var(--radius)] bg-khaki text-white md:aspect-auto md:min-h-[560px]">
        <img
          :src="promoArrivals"
          alt="New Arrivals"
          loading="lazy"
          class="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[var(--ease-sine-in-out)] group-hover/promo:scale-105"
        />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent"></div>
        <div class="absolute inset-0 flex flex-col justify-between p-6">
          <div></div>
          <div>
            <h2 class="mb-6 font-serif text-2xl leading-tight tracking-wide md:text-3xl">
              New Arrivals
            </h2>
            <div class="grid grid-cols-2 gap-2">
              <RouterLink to="/collection?gender=mens" class="btn btn-outline-white">Shop Men</RouterLink>
              <RouterLink to="/collection?gender=womens" class="btn btn-outline-white">Shop Women</RouterLink>
            </div>
          </div>
        </div>
      </div>

      <!-- Card 3: Fresh Colors For Summer -->
      <div class="group/promo relative aspect-[0.77] overflow-hidden rounded-[var(--radius)] bg-khaki text-white md:aspect-auto md:min-h-[560px]">
        <img
          :src="promoColors"
          alt="Fresh Colors For Summer"
          loading="lazy"
          class="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[var(--ease-sine-in-out)] group-hover/promo:scale-105"
        />
        <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent"></div>
        <div class="absolute inset-0 flex flex-col justify-between p-6">
          <div></div>
          <div>
            <h2 class="mb-6 font-serif text-2xl leading-tight tracking-wide md:text-3xl">
              Fresh Colors For Summer
            </h2>
            <div class="grid grid-cols-2 gap-2">
              <RouterLink to="/collection?gender=mens" class="btn btn-outline-white">Shop Men</RouterLink>
              <RouterLink to="/collection?gender=womens" class="btn btn-outline-white">Shop Women</RouterLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== 5. BRAND MESSAGE STRIP ===== -->
    <section class="px-2.5 pb-2.5 pt-2.5">
      <div class="grid gap-2.5 rounded-[var(--radius)] bg-natural-white px-6 py-14 text-center md:grid-cols-3 md:px-10">
        <div class="flex flex-col items-center gap-3 px-4">
          <p class="font-mono text-xs tracking-widest uppercase">Natural Materials</p>
          <p class="max-w-xs text-sm text-light-charcoal">
            Merino wool, eucalyptus fibre and sugarcane — softer on your feet, softer on the planet.
          </p>
        </div>
        <div class="flex flex-col items-center gap-3 px-4">
          <p class="font-mono text-xs tracking-widest uppercase">Free Shipping</p>
          <p class="max-w-xs text-sm text-light-charcoal">
            On every order over $100, with free returns and exchanges inside 30 days.
          </p>
        </div>
        <div class="flex flex-col items-center gap-3 px-4">
          <p class="font-mono text-xs tracking-widest uppercase">Carbon Footprint</p>
          <p class="max-w-xs text-sm text-light-charcoal">
            Every product carries its carbon number, the way food carries calories.
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
