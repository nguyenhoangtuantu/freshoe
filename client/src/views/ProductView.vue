<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import api from '@/composables/useApi'
import { useCartStore } from '@/stores/cartStore'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/composables/useToast'
import ProductCard from '@/components/product/ProductCard.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'

const route = useRoute()
const cart = useCartStore()
const auth = useAuthStore()
const toast = useToast()

const product = ref(null)
const relatedProducts = ref([])
const reviews = ref([])
const reviewStats = ref({ averageRating: 0, totalReviews: 0 })
const loading = ref(true)
const error = ref('')

// Selected options
const selectedSize = ref('')
const selectedQuantity = ref(1)
const activeImageIndex = ref(0)
const addingToCart = ref(false)

// Computed
const images = computed(() => product.value?.images || [])
const variants = computed(() => product.value?.variants || [])
const currentImage = computed(() => images.value[activeImageIndex.value]?.url || images.value[0]?.url || '')

const isOnSale = computed(() => {
  if (!product.value) return false
  const compare = Number(product.value.compareAtPrice)
  const price = Number(product.value.price)
  return Boolean(compare && compare > price)
})

const discountPercent = computed(() => {
  if (!isOnSale.value) return 0
  const compare = Number(product.value.compareAtPrice)
  const price = Number(product.value.price)
  return Math.round((1 - price / compare) * 100)
})

const selectedVariant = computed(() =>
  variants.value.find((v) => v.size === selectedSize.value)
)

const isOutOfStock = computed(() => {
  if (!selectedVariant.value) return false
  return selectedVariant.value.stock <= 0
})

// Pairs of the selected size already in the cart. Stock is checked against the
// total (cart + this add), the same rule the server applies on /cart/add.
const inCartQty = computed(() => cart.quantityOf(product.value?.id, selectedSize.value))

const averageRating = computed(() => {
  if (reviewStats.value.totalReviews > 0) return reviewStats.value.averageRating
  return Number(product.value?.rating || 0)
})

const totalReviews = computed(() => {
  if (reviewStats.value.totalReviews > 0) return reviewStats.value.totalReviews
  return Number(product.value?.reviewCount || 0)
})

// Fetch product & reviews
async function fetchProduct() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get(`/products/${route.params.handle}`)
    if (!data?.product) {
      error.value = 'Product not found'
      return
    }

    product.value = data.product
    relatedProducts.value = data.relatedProducts || []

    // Auto-select first in-stock size
    const firstInStock = data.product.variants?.find((v) => v.stock > 0)
    if (firstInStock) {
      selectedSize.value = firstInStock.size
    } else if (data.product.variants?.length) {
      selectedSize.value = data.product.variants[0].size
    } else {
      selectedSize.value = ''
    }

    // Fetch reviews
    if (data.product.id) {
      try {
        const reviewRes = await api.get(`/reviews/${data.product.id}`)
        reviews.value = reviewRes.data.reviews || []
        reviewStats.value = {
          averageRating: reviewRes.data.averageRating || 0,
          totalReviews: reviewRes.data.totalReviews || 0,
        }
      } catch {
        /* reviews optional */
      }
    }
  } catch (e) {
    error.value = e.response?.data?.message || e.response?.data?.error || 'Product not found'
  } finally {
    loading.value = false
  }
}

// Add to cart
async function addToCart() {
  if (!selectedSize.value) {
    toast.warning('Please select a size')
    return
  }
  if (isOutOfStock.value) {
    toast.error('This size is sold out')
    return
  }
  const stock = selectedVariant.value?.stock ?? 0
  if (inCartQty.value + selectedQuantity.value > stock) {
    toast.warning(
      inCartQty.value >= stock
        ? `All ${stock} pairs in size ${selectedSize.value} are already in your cart`
        : `Only ${stock - inCartQty.value} more available in size ${selectedSize.value}`,
    )
    return
  }

  addingToCart.value = true
  try {
    if (auth.isLoggedIn) {
      await cart.addItem(product.value.id, selectedSize.value, selectedQuantity.value)
    } else {
      cart.addItemLocal(product.value.id, selectedSize.value, selectedQuantity.value, {
        title: product.value.title,
        price: product.value.price,
        handle: product.value.handle,
        image: images.value[0]?.url,
      })
    }
    toast.success('Added to cart!')
  } catch (e) {
    toast.error(e.response?.data?.error || e.response?.data?.message || 'Failed to add item to cart')
  } finally {
    addingToCart.value = false
  }
}

watch(
  () => route.params.handle,
  (newHandle) => {
    if (newHandle) {
      activeImageIndex.value = 0
      window.scrollTo({ top: 0, behavior: 'smooth' })
      fetchProduct()
    }
  }
)

// PDP detail accordions — allbirds stacks these under the buy box
const openPanel = ref('description')
const panels = computed(() => {
  if (!product.value) return []
  return [
    {
      key: 'description',
      title: 'Description',
      body: product.value.description || 'No description available for this product.',
    },
    {
      key: 'materials',
      title: 'Materials',
      body: `Made with ${product.value.material || 'natural materials'}, sourced from responsibly managed suppliers. Machine washable on a gentle cycle.`,
    },
    {
      key: 'shipping',
      title: 'Shipping & Returns',
      body: 'Free ground shipping on orders over $100. Free returns and exchanges within 30 days of delivery.',
    },
  ]
})

onMounted(fetchProduct)
</script>

<template>
  <div class="page pb-10">
    <!-- Loading -->
    <div v-if="loading" class="flex min-h-[50vh] items-center justify-center py-24">
      <LoadingSpinner />
    </div>

    <!-- Error / 404 -->
    <div
      v-else-if="error || !product"
      class="mx-auto my-12 max-w-lg rounded-[var(--radius)] bg-white px-6 py-20 text-center"
    >
      <h2 class="mb-3 font-serif text-2xl md:text-3xl">Product Not Found</h2>
      <p class="mb-6 text-sm text-light-charcoal">
        {{ error || 'The requested product could not be found.' }}
      </p>
      <RouterLink to="/collection" class="btn btn-secondary btn-large mx-auto w-fit">
        Back to Shop
      </RouterLink>
    </div>

    <template v-else>
      <!-- Breadcrumb -->
      <nav class="mb-2.5 text-xs/4 text-light-charcoal" aria-label="breadcrumbs">
        <ol class="flex min-w-0 items-center overflow-x-hidden [&>li]:tracking-wide">
          <li class="min-w-0"><RouterLink to="/" class="hover:underline">Home</RouterLink></li>
          <li class="min-w-0">
            <span class="mx-1.5">/</span>
            <RouterLink to="/collection" class="hover:underline">Shoes</RouterLink>
          </li>
          <li class="min-w-0">
            <span class="mx-1.5">/</span>
            <span class="truncate whitespace-nowrap text-black" aria-current="page">{{ product.title }}</span>
          </li>
        </ol>
      </nav>

      <div class="grid items-start gap-2.5 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_460px] xl:gap-8">
        <!-- ===== GALLERY ===== -->
        <div class="grid gap-2.5 sm:grid-cols-2">
          <div
            v-for="(img, idx) in images"
            :key="img.id || idx"
            class="aspect-square overflow-hidden rounded-[var(--radius)] bg-white"
            :class="idx === 0 ? 'sm:col-span-2' : ''"
          >
            <img
              :src="img.url"
              :alt="`${product.title} — view ${idx + 1}`"
              :loading="idx === 0 ? 'eager' : 'lazy'"
              class="size-full object-cover"
            />
          </div>
          <div
            v-if="!images.length"
            class="col-span-full flex aspect-square items-center justify-center rounded-[var(--radius)] bg-white text-xs tracking-wider text-light-charcoal uppercase"
          >
            No Image
          </div>
        </div>

        <!-- ===== INFO PANEL ===== -->
        <div class="flex flex-col gap-6 py-2 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]">
          <div class="flex flex-col gap-3">
            <h1 class="font-serif text-2xl md:text-3xl">{{ product.title }}</h1>

            <p v-if="product.category?.name" class="font-mono text-xs tracking-wider text-light-charcoal uppercase md:text-sm">
              {{ product.category.name }}
              <template v-if="product.material">
                · {{ product.material }}
              </template>
            </p>

            <div class="flex flex-row items-baseline gap-2">
              <div class="flex items-center gap-1.5 text-lg font-medium tracking-wider uppercase">
                <span :class="isOnSale ? 'text-red' : 'text-black'">
                  ${{ Number(product.price).toFixed(2) }}
                </span>
                <span v-if="isOnSale" class="text-sm font-normal text-light-charcoal line-through">
                  ${{ Number(product.compareAtPrice).toFixed(2) }}
                </span>
              </div>
              <div class="ml-1 flex items-center self-stretch md:ml-0">
                <span class="block rounded-full bg-natural-white px-2 py-1 text-xs leading-4 font-medium tracking-wider uppercase italic">
                  <template v-if="isOnSale">{{ discountPercent }}% off</template>
                  <template v-else>+ Free shipping</template>
                </span>
              </div>
            </div>

            <!-- Rating -->
            <div class="flex items-center gap-2 text-xs tracking-wide">
              <span class="text-black" aria-hidden="true">
                {{ '★'.repeat(Math.round(averageRating)) }}{{ '☆'.repeat(5 - Math.round(averageRating)) }}
              </span>
              <span class="text-light-charcoal">
                <template v-if="totalReviews > 0">
                  {{ averageRating.toFixed(1) }} ({{ totalReviews }} {{ totalReviews === 1 ? 'review' : 'reviews' }})
                </template>
                <template v-else>No reviews yet</template>
              </span>
            </div>
          </div>

          <!-- ===== SIZE SELECTOR ===== -->
          <div class="flex w-full flex-col gap-4">
            <div class="flex gap-4 text-sm uppercase">
              <span class="border-b border-black font-mono tracking-wider">
                {{ product.gender === 'womens' ? "Women's Sizes" : "Men's Sizes" }}
              </span>
              <span v-if="selectedSize" class="font-mono tracking-wider text-light-charcoal">
                Selected: {{ selectedSize }}
              </span>
            </div>

            <ul class="grid grid-cols-4 gap-2 sm:grid-cols-5 xl:grid-cols-6">
              <li
                v-for="variant in variants"
                :key="variant.id"
                class="relative overflow-hidden"
              >
                <button
                  type="button"
                  :disabled="variant.stock <= 0"
                  :aria-label="`Select size ${variant.size}`"
                  class="btn-size"
                  :class="selectedSize === variant.size ? 'btn-size--selected' : ''"
                  @click="variant.stock > 0 ? (selectedSize = variant.size) : null"
                >
                  {{ variant.size }}
                  <span
                    v-if="variant.stock <= 0"
                    class="crossed-bg pointer-events-none absolute inset-0"
                    aria-hidden="true"
                  ></span>
                </button>
              </li>
            </ul>
            <p v-if="!variants.length" class="text-xs tracking-wide text-light-charcoal">
              No sizes available for this product.
            </p>
            <p
              v-else-if="selectedVariant && selectedVariant.stock > 0 && selectedVariant.stock <= 5"
              class="text-xs tracking-wide text-red"
            >
              Only {{ selectedVariant.stock }} left in size {{ selectedSize }}
            </p>
          </div>

          <!-- ===== ADD TO CART ===== -->
          <div class="flex items-center gap-2.5">
            <button
              type="button"
              :disabled="addingToCart || isOutOfStock || !variants.length"
              class="btn btn-secondary btn-large btn-add-to-cart"
              @click="addToCart"
            >
              <template v-if="addingToCart">Adding…</template>
              <template v-else-if="isOutOfStock">Sold Out</template>
              <template v-else>Add to Cart — ${{ Number(product.price).toFixed(2) }}</template>
            </button>
          </div>

          <!-- ===== ACCORDIONS ===== -->
          <div class="border-t border-stroke">
            <div v-for="panel in panels" :key="panel.key" class="border-b border-stroke">
              <button
                type="button"
                class="flex w-full cursor-pointer items-center justify-between py-4 text-left"
                :aria-expanded="openPanel === panel.key"
                @click="openPanel = openPanel === panel.key ? '' : panel.key"
              >
                <span class="font-mono text-xs tracking-widest uppercase">{{ panel.title }}</span>
                <span class="leading-none">{{ openPanel === panel.key ? '−' : '+' }}</span>
              </button>
              <div v-if="openPanel === panel.key" class="pb-5 text-sm leading-relaxed whitespace-pre-line text-light-charcoal">
                {{ panel.body }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== REVIEWS ===== -->
      <section class="mt-16">
        <h2 class="mb-6 font-mono text-sm font-medium tracking-wider uppercase md:text-base">
          Reviews ({{ totalReviews }})
        </h2>

        <div v-if="reviews.length > 0" class="grid gap-2.5 md:grid-cols-2">
          <article
            v-for="review in reviews"
            :key="review.id"
            class="rounded-[var(--radius)] bg-white p-5"
          >
            <div class="mb-2 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-sm" aria-hidden="true">
                  {{ '★'.repeat(review.rating) }}{{ '☆'.repeat(5 - review.rating) }}
                </span>
                <span class="text-xs font-medium tracking-wider uppercase">
                  {{ review.user?.name || 'Anonymous' }}
                </span>
              </div>
              <span class="text-xs text-light-charcoal">
                {{ new Date(review.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) }}
              </span>
            </div>
            <p v-if="review.comment" class="text-sm leading-relaxed text-light-charcoal">
              {{ review.comment }}
            </p>
          </article>
        </div>
        <p v-else class="text-sm text-light-charcoal">
          No customer reviews yet. Be the first to review.
        </p>
      </section>

      <!-- ===== RELATED ===== -->
      <section v-if="relatedProducts.length > 0" class="mt-16">
        <h2 class="mb-6 font-mono text-sm font-medium tracking-wider uppercase md:text-base">
          You May Also Like
        </h2>
        <div class="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <ProductCard v-for="rp in relatedProducts" :key="rp.id" :product="rp" />
        </div>
      </section>
    </template>
  </div>
</template>
