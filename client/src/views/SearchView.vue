<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '@/composables/useApi'
import ProductCard from '@/components/product/ProductCard.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import Pagination from '@/components/ui/Pagination.vue'

/**
 * allbirds' /search: an underlined "What are you looking for?" field centred
 * above the product grid. Results update as you type; with an empty box the
 * grid shows featured products instead of a blank page. ?q= in the URL is the
 * source of truth, so a search survives a reload and can be shared.
 */
const route = useRoute()
const router = useRouter()

const input = ref(null)
const draft = ref(String(route.query.q || ''))
const term = computed(() => String(route.query.q || '').trim())

const products = ref([])
const pagination = ref({ page: 1, limit: 12, total: 0, totalPages: 1 })
const currentPage = ref(1)
const loading = ref(true)
const error = ref('')

// Each pause in typing fires a request; a slow response that lands after a
// newer one is dropped so the grid never shows results for an older term.
let latestRequest = 0

async function fetchProducts() {
  const id = ++latestRequest
  loading.value = true
  error.value = ''
  try {
    const params = { sort: 'featured', page: currentPage.value, limit: 12 }
    if (term.value) params.q = term.value
    const { data } = await api.get('/products', { params })
    if (id !== latestRequest) return
    products.value = data.products || []
    pagination.value = data.pagination || { page: 1, limit: 12, total: 0, totalPages: 1 }
  } catch (err) {
    if (id !== latestRequest) return
    error.value = 'Search is unavailable right now. Please try again.'
    console.error('Search failed:', err)
  } finally {
    if (id === latestRequest) loading.value = false
  }
}

// The last q this view wrote into the URL — lets the route watcher tell our
// own navigation apart from back/forward, so keystrokes typed while the
// router is still resolving aren't overwritten.
let committed = term.value
let debounce = null

function commit() {
  clearTimeout(debounce)
  const q = draft.value.trim()
  if (q === term.value) return
  committed = q
  router.replace({ query: q ? { q } : {} })
}

watch(draft, () => {
  clearTimeout(debounce)
  debounce = setTimeout(commit, 300)
})

watch(term, (q) => {
  if (route.name !== 'search') return
  if (q !== committed) {
    committed = q
    draft.value = q
  }
  currentPage.value = 1
  fetchProducts()
})

function handlePageChange(page) {
  currentPage.value = page
  window.scrollTo({ top: 0, behavior: 'smooth' })
  fetchProducts()
}

onMounted(() => {
  input.value?.focus()
  fetchProducts()
})

// a pending commit would otherwise rewrite the query of the page we left for
onUnmounted(() => clearTimeout(debounce))
</script>

<template>
  <div class="page pb-10">
    <!-- ===== SEARCH FIELD ===== -->
    <form role="search" class="mx-auto mt-6 mb-8 max-w-[700px] lg:mt-14 lg:mb-12" @submit.prevent="commit">
      <div
        class="flex items-center gap-2 border-b border-light-charcoal transition-colors duration-200 ease-[var(--ease-sine-in-out)] focus-within:border-black"
      >
        <input
          ref="input"
          v-model="draft"
          type="search"
          name="q"
          aria-label="Search products"
          placeholder="What are you looking for?"
          autocomplete="off"
          enterkeyhint="search"
          class="min-w-0 flex-1 bg-transparent py-2.5 text-base tracking-wide outline-none placeholder:text-light-charcoal"
        />
        <button
          type="submit"
          aria-label="Search"
          class="cursor-pointer p-1 [transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
        >
          <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.5-4.5m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </button>
      </div>
    </form>

    <!-- ===== RESULTS ===== -->
    <div class="mx-auto max-w-[1360px]">
      <p class="mb-4 min-h-5 text-sm tracking-wide text-light-charcoal" aria-live="polite">
        <template v-if="term && !loading && !error">
          {{ pagination.total }} {{ pagination.total === 1 ? 'result' : 'results' }} for “{{ term }}”
        </template>
      </p>

      <LoadingSpinner v-if="loading && !products.length" />

      <div v-else-if="error" class="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
        <p class="text-sm tracking-wide text-red">{{ error }}</p>
        <button type="button" class="btn btn-outline-black mx-auto mt-4" @click="fetchProducts">
          Try Again
        </button>
      </div>

      <div v-else-if="!products.length" class="rounded-[var(--radius)] bg-white px-4 py-16 text-center">
        <p class="mb-2 text-xl/6 tracking-wide">No results for “{{ term }}”</p>
        <p class="mb-6 text-sm text-light-charcoal">Check the spelling, or try a broader word like “runner” or “wool”.</p>
        <RouterLink to="/collection" class="btn btn-outline-black mx-auto w-fit">Shop All</RouterLink>
      </div>

      <template v-else>
        <div
          class="grid grid-cols-2 gap-2.5 transition-opacity duration-200 md:grid-cols-4"
          :class="loading ? 'opacity-50' : ''"
        >
          <ProductCard v-for="product in products" :key="product.id" :product="product" />
        </div>

        <Pagination
          v-if="term"
          :current-page="pagination.page"
          :total-pages="pagination.totalPages"
          @update:current-page="handlePageChange"
        />
      </template>
    </div>
  </div>
</template>
