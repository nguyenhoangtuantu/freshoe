<script setup>
import { ref, watch, onMounted, computed } from 'vue'
import { useRoute } from 'vue-router'
import api from '@/composables/useApi'
import ProductCard from '@/components/product/ProductCard.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import Pagination from '@/components/ui/Pagination.vue'

const route = useRoute()

const products = ref([])
const pagination = ref({ page: 1, limit: 12, total: 0, totalPages: 1 })
const filterOptions = ref({ genders: [], materials: [], hues: [], priceRange: { min: 0, max: 0 } })
const loading = ref(true)
const error = ref('')

const currentPage = ref(1)
const searchQuery = ref('')
const selectedSort = ref('featured')
const selectedGenders = ref([])
const selectedMaterials = ref([])
const filtersOpen = ref(false)

const sortOptions = [
  { value: 'featured', label: 'Featured' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price_asc', label: 'Price, low to high' },
  { value: 'price_desc', label: 'Price, high to low' },
  { value: 'newest', label: 'Date, new to old' },
]

const pageTitle = computed(() => {
  const slug = route.params.slug
  if (slug === 'mens') return "Men's Shoes"
  if (slug === 'womens') return "Women's Shoes"
  return 'All Shoes'
})

const pageBlurb = computed(() => {
  const slug = route.params.slug
  if (slug === 'mens') return 'Sustainable, supportive, and wildly comfortable, our sneakers are always ready when you are.'
  if (slug === 'womens') return 'Made from natural materials and built for all-day wear, wherever the day takes you.'
  return 'Every shoe we make, from runners to loungers, in one place.'
})

const activeFilterCount = computed(() => selectedGenders.value.length + selectedMaterials.value.length)

const heroImage = computed(() => products.value[0]?.images?.[0]?.url || '')

function formatGender(val) {
  if (val === 'mens') return 'Men'
  if (val === 'womens') return 'Women'
  return val
}

async function fetchFilterOptions() {
  try {
    const { data } = await api.get('/products/filters/options')
    filterOptions.value = {
      genders: data.genders || [],
      materials: data.materials || [],
      hues: data.hues || [],
      priceRange: data.priceRange || { min: 0, max: 0 },
    }
  } catch (err) {
    console.error('Failed to load filter options:', err)
  }
}

async function fetchProducts() {
  loading.value = true
  error.value = ''
  try {
    const params = {
      page: currentPage.value,
      limit: 12,
      sort: selectedSort.value,
    }

    const slug = route.params.slug
    if (slug === 'mens' || slug === 'womens') {
      params.gender = slug
    } else if (selectedGenders.value.length > 0) {
      params.gender = selectedGenders.value.join(',')
    }

    if (selectedMaterials.value.length > 0) {
      params.material = selectedMaterials.value.join(',')
    }

    if (searchQuery.value.trim()) {
      params.q = searchQuery.value.trim()
    }

    if (route.query.category) {
      params.category = route.query.category
    }

    const { data } = await api.get('/products', { params })
    products.value = data.products || []
    pagination.value = data.pagination || { page: 1, limit: 12, total: 0, totalPages: 1 }
  } catch (err) {
    error.value = 'Failed to load products. Please try again later.'
    console.error('Error fetching products:', err)
  } finally {
    loading.value = false
  }
}

function toggleFilter(arr, value) {
  const idx = arr.indexOf(value)
  if (idx === -1) arr.push(value)
  else arr.splice(idx, 1)
  currentPage.value = 1
  fetchProducts()
}

function clearFilters() {
  selectedGenders.value = []
  selectedMaterials.value = []
  currentPage.value = 1
  fetchProducts()
}

function handlePageChange(page) {
  currentPage.value = page
  window.scrollTo({ top: 0, behavior: 'smooth' })
  fetchProducts()
}

function handleSortChange() {
  currentPage.value = 1
  fetchProducts()
}

let searchTimeout = null
watch(searchQuery, () => {
  clearTimeout(searchTimeout)
  searchTimeout = setTimeout(() => {
    currentPage.value = 1
    fetchProducts()
  }, 400)
})

watch(
  () => route.params.slug,
  () => {
    currentPage.value = 1
    selectedGenders.value = []
    selectedMaterials.value = []
    searchQuery.value = ''
    selectedSort.value = 'featured'
    fetchProducts()
  },
)

watch(
  () => route.query.category,
  () => {
    currentPage.value = 1
    fetchProducts()
  },
)

onMounted(() => {
  searchQuery.value = route.query.q ? String(route.query.q) : ''
  fetchFilterOptions()
  fetchProducts()
})
</script>

<template>
  <div class="px-2.5 pb-10">
    <!-- ===== COLLECTION HERO =====
         allbirds runs the breadcrumb and title straight over a full-bleed
         image: breadcrumb pt-15/lg:pt-16 to clear the floating header,
         copy pinned to the bottom-left of the frame. -->
    <section class="relative mb-2.5 aspect-[16/9] overflow-hidden rounded bg-khaki text-white md:aspect-[1119/300]">
      <img
        v-if="heroImage"
        :src="heroImage"
        alt=""
        aria-hidden="true"
        class="pointer-events-none absolute top-1/2 right-4 w-[55%] max-w-none -translate-y-1/2 object-contain drop-shadow-[0_30px_50px_rgb(0_0_0/0.45)] md:right-16 md:w-[32%]"
      />
      <div class="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent"></div>

      <div class="absolute inset-0 flex flex-col">
        <nav
          class="relative z-[var(--z-content)] px-2.5 pt-15 text-xs/4 text-white lg:pt-16"
          aria-label="breadcrumbs"
        >
          <ol class="flex w-full max-w-full min-w-0 items-center overflow-x-hidden [&>li]:tracking-wide">
            <li class="min-w-0">
              <RouterLink to="/" title="Home" class="whitespace-nowrap hover:underline">Home</RouterLink>
            </li>
            <li class="min-w-0">
              <span class="mx-1.5">/</span>
              <span class="truncate whitespace-nowrap" aria-current="page">{{ pageTitle }}</span>
            </li>
          </ol>
        </nav>

        <div class="flex flex-1 flex-col items-start justify-end p-6 text-left md:-mt-6">
          <h1 class="relative z-[var(--z-content)] mb-2 text-xl/6 text-white md:text-2xl/8">
            {{ pageTitle }}
          </h1>
          <div class="relative z-[var(--z-content)] text-sm/5 text-natural-white md:max-w-1/2">
            <p>{{ pageBlurb }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ===== FILTER + SORT BAR ===== -->
    <div class="relative z-[var(--z-widget)] mb-4 hidden h-16 items-center justify-between rounded-full bg-natural-white px-4 py-3 lg:flex">
      <div class="flex min-w-0 flex-1 items-center gap-5 overflow-hidden">
        <button
          type="button"
          class="flex flex-shrink-0 cursor-pointer items-center gap-2"
          :aria-expanded="filtersOpen"
          @click="filtersOpen = !filtersOpen"
        >
          <span class="flex items-center justify-center rounded-full border border-black p-1">
            <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path v-if="!filtersOpen" stroke-linecap="round" d="M4 7h16M7 12h10M10 17h4" />
              <path v-else stroke-linecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </span>
          <span class="text-sm font-medium tracking-wide text-light-charcoal uppercase">
            {{ filtersOpen ? 'Collapse filters' : 'Filter' }}
          </span>
          <span class="text-sm text-light-charcoal">({{ pagination.total }} products)</span>
        </button>

        <div class="scrollbar-hidden flex min-w-0 flex-1 items-center gap-2.5 overflow-x-auto scroll-smooth pr-6">
          <button
            v-for="g in selectedGenders"
            :key="`g-${g}`"
            type="button"
            class="btn btn-outline-black btn-small"
            @click="toggleFilter(selectedGenders, g)"
          >
            {{ formatGender(g) }} ✕
          </button>
          <button
            v-for="m in selectedMaterials"
            :key="`m-${m}`"
            type="button"
            class="btn btn-outline-black btn-small"
            @click="toggleFilter(selectedMaterials, m)"
          >
            {{ m }} ✕
          </button>
          <button
            v-if="activeFilterCount"
            type="button"
            class="flex-shrink-0 cursor-pointer text-xs tracking-wide text-light-charcoal underline"
            @click="clearFilters"
          >
            Clear all
          </button>
        </div>
      </div>

      <div class="flex flex-shrink-0 items-center gap-4">
        <div class="pill-group">
          <RouterLink
            to="/collection/mens"
            class="btn"
            :class="route.params.slug === 'mens' ? 'bg-black text-natural-white-60' : ''"
          >
            Men
          </RouterLink>
          <RouterLink
            to="/collection/womens"
            class="btn"
            :class="route.params.slug === 'womens' ? 'bg-black text-natural-white-60' : ''"
          >
            Women
          </RouterLink>
        </div>

        <div class="group relative h-full">
          <select
            v-model="selectedSort"
            aria-label="Sort by:"
            class="btn btn-outline-black h-[41px] min-w-fit cursor-pointer appearance-none pr-10 text-left"
            @change="handleSortChange"
          >
            <option v-for="opt in sortOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
          <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </div>
      </div>
    </div>

    <!-- ===== MOBILE FILTER BAR ===== -->
    <div class="mb-2.5 flex items-center justify-between gap-2 rounded-full bg-natural-white px-3 py-2 lg:hidden">
      <button
        type="button"
        class="flex cursor-pointer items-center gap-2"
        :aria-expanded="filtersOpen"
        @click="filtersOpen = !filtersOpen"
      >
        <span class="flex items-center justify-center rounded-full border border-black p-1">
          <svg class="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" d="M4 7h16M7 12h10M10 17h4" />
          </svg>
        </span>
        <span class="text-xs font-medium tracking-wide text-light-charcoal uppercase">Filter</span>
        <span class="text-xs text-light-charcoal">({{ pagination.total }})</span>
      </button>

      <select
        v-model="selectedSort"
        aria-label="Sort by:"
        class="btn btn-outline-black cursor-pointer appearance-none"
        @change="handleSortChange"
      >
        <option v-for="opt in sortOptions" :key="opt.value" :value="opt.value">
          {{ opt.label }}
        </option>
      </select>
    </div>

    <!-- ===== FILTER PANEL ===== -->
    <div v-if="filtersOpen" class="mb-2.5 rounded-[var(--radius)] bg-natural-white p-6">
      <div class="grid gap-8 md:grid-cols-3">
        <div v-if="!route.params.slug && filterOptions.genders.length">
          <p class="mb-4 font-mono text-xs tracking-widest uppercase">Gender</p>
          <div class="grid gap-3">
            <label
              v-for="g in filterOptions.genders"
              :key="g.value"
              class="flex cursor-pointer items-center gap-2.5 text-xs tracking-wide select-none"
            >
              <input
                type="checkbox"
                class="checkbox size-4"
                :checked="selectedGenders.includes(g.value)"
                @change="toggleFilter(selectedGenders, g.value)"
              />
              <span class="capitalize">{{ formatGender(g.value) }}</span>
              <span class="text-light-charcoal">({{ g.count }})</span>
            </label>
          </div>
        </div>

        <div v-if="filterOptions.materials.length">
          <p class="mb-4 font-mono text-xs tracking-widest uppercase">Material</p>
          <div class="grid gap-3">
            <label
              v-for="m in filterOptions.materials"
              :key="m.value"
              class="flex cursor-pointer items-center gap-2.5 text-xs tracking-wide select-none"
            >
              <input
                type="checkbox"
                class="checkbox size-4"
                :checked="selectedMaterials.includes(m.value)"
                @change="toggleFilter(selectedMaterials, m.value)"
              />
              <span class="capitalize">{{ m.value }}</span>
              <span class="text-light-charcoal">({{ m.count }})</span>
            </label>
          </div>
        </div>

        <div>
          <p class="mb-4 font-mono text-xs tracking-widest uppercase">Search</p>
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Search shoes"
            class="field"
          />
          <p v-if="filterOptions.priceRange.max > 0" class="mt-4 text-xs tracking-wide text-light-charcoal">
            Prices from ${{ filterOptions.priceRange.min }} to ${{ filterOptions.priceRange.max }}
          </p>
        </div>
      </div>
    </div>

    <!-- ===== GRID ===== -->
    <LoadingSpinner v-if="loading" />

    <div v-else-if="error" class="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
      <p class="text-sm tracking-wide text-red">{{ error }}</p>
      <button type="button" class="btn btn-outline-black mx-auto mt-4" @click="fetchProducts">
        Try Again
      </button>
    </div>

    <div v-else-if="products.length === 0" class="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
      <p class="mb-2 text-xl/6 tracking-wide">No products found</p>
      <p class="text-sm text-light-charcoal">Try changing your filters or search terms.</p>
    </div>

    <template v-else>
      <div class="grid grid-flow-dense grid-cols-2 gap-2.5 md:grid-cols-4">
        <ProductCard v-for="product in products" :key="product.id" :product="product" />
      </div>

      <Pagination
        :current-page="pagination.page"
        :total-pages="pagination.totalPages"
        @update:current-page="handlePageChange"
      />
    </template>
  </div>
</template>
