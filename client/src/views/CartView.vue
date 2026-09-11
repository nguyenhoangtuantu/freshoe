<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useCartStore } from '@/stores/cartStore'
import { useToast } from '@/composables/useToast'
import { formatPrice } from '@/composables/useFormat'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'

const router = useRouter()
const cart = useCartStore()
const toast = useToast()

const couponCode = ref('')
const couponError = ref('')
const applyingCoupon = ref(false)
const updatingKey = ref('')

// Guest and DB cart items have different shapes — normalise to one so the
// template does not have to branch.
const lines = computed(() =>
  cart.items.map((i) => {
    const isDbItem = !!i.product
    return {
      key: isDbItem ? `db-${i.cartItemId}` : `local-${i.productId}-${i.size}`,
      cartItemId: i.cartItemId,
      productId: i.productId,
      size: i.size,
      quantity: i.quantity,
      title: isDbItem ? i.product.title : i.title,
      handle: isDbItem ? i.product.handle : i.handle,
      image: isDbItem ? i.product.images?.[0]?.url : i.image,
      price: isDbItem ? i.product.price : i.price,
      lineTotal: isDbItem ? i.lineTotal : Number(i.price || 0) * i.quantity,
      stock: i.stock,
      available: isDbItem ? i.available : !i.unavailable && (i.stock === null || i.stock >= i.quantity),
      // why this line blocks checkout, if it does
      issue:
        i.stock === 0
          ? 'Sold out'
          : (isDbItem ? !i.product.isActive : i.unavailable)
            ? 'No longer available'
            : i.stock !== null && i.stock < i.quantity
              ? `Only ${i.stock} left in size ${i.size}`
              : '',
    }
  }),
)

const freeShippingGap = computed(() => Math.max(0, 100 - cart.subtotal))

async function updateQuantity(line, quantity) {
  updatingKey.value = line.key
  try {
    await cart.setQuantity(line, quantity)
  } catch (e) {
    toast.error(e.response?.data?.error || 'Could not update the quantity')
  } finally {
    updatingKey.value = ''
  }
}

function changeQuantity(line, delta) {
  const next = line.quantity + delta
  if (next < 1) return
  // Only increases are capped — a line already above stock must still step down
  if (delta > 0 && line.stock !== null && next > line.stock) {
    toast.warning(`Only ${line.stock} left in size ${line.size}`)
    return
  }
  updateQuantity(line, next)
}

const atStockLimit = (line) => line.stock !== null && line.quantity >= line.stock

async function removeLine(line) {
  updatingKey.value = line.key
  try {
    await cart.removeLine(line)
    toast.success('Removed from cart')
  } catch (e) {
    toast.error(e.response?.data?.error || 'Could not remove that item')
  } finally {
    updatingKey.value = ''
  }
}

async function applyCoupon() {
  const code = couponCode.value.trim()
  if (!code) return

  couponError.value = ''
  applyingCoupon.value = true
  try {
    const data = await cart.validateCoupon(code)
    if (data.valid) {
      toast.success(`Applied ${data.coupon.code}`)
      couponCode.value = ''
    }
  } catch (e) {
    couponError.value = e.response?.data?.error || 'That promo code is not valid'
  } finally {
    applyingCoupon.value = false
  }
}

function removeCoupon() {
  cart.clearCoupon()
  couponError.value = ''
}

function goToCheckout() {
  if (cart.hasUnavailableItems) {
    toast.error('Some items are sold out or over the available stock')
    return
  }
  router.push('/checkout')
}

onMounted(() => cart.loadCart())
</script>

<template>
  <div class="page pb-12">
    <div class="mb-6">
      <p class="mb-2 font-mono text-xs tracking-widest text-light-charcoal uppercase">Your order</p>
      <h1 class="font-serif text-2xl md:text-3xl">Cart</h1>
    </div>

    <LoadingSpinner v-if="cart.loading || cart.refreshing" />

    <!-- Empty -->
    <div v-else-if="cart.isEmpty" class="rounded-[var(--radius)] bg-white py-20 text-center">
      <p class="mb-6 font-serif text-2xl">Your cart is empty</p>
      <RouterLink to="/collection" class="btn btn-secondary btn-large mx-auto w-fit">
        Continue Shopping
      </RouterLink>
    </div>

    <div v-else class="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
      <!-- LINE ITEMS -->
      <div class="grid content-start gap-2.5 lg:col-span-2">
        <div
          v-for="line in lines"
          :key="line.key"
          class="flex gap-4 rounded-[var(--radius)] bg-white p-4"
          :class="{ 'opacity-60': updatingKey === line.key }"
        >
          <RouterLink
            :to="line.handle ? `/product/${line.handle}` : '/collection'"
            class="size-24 flex-shrink-0 overflow-hidden rounded-xl bg-natural-white-25"
          >
            <img
              v-if="line.image"
              :src="line.image"
              :alt="line.title"
              class="size-full object-cover"
              loading="lazy"
            />
          </RouterLink>

          <div class="min-w-0 flex-1">
            <div class="flex justify-between gap-3">
              <div class="min-w-0">
                <RouterLink
                  :to="line.handle ? `/product/${line.handle}` : '/collection'"
                  class="block truncate text-xs font-medium tracking-wider uppercase hover:underline md:text-sm"
                >
                  {{ line.title || 'Product' }}
                </RouterLink>
                <p class="mt-1 text-xs tracking-wide text-light-charcoal">Size {{ line.size }}</p>
              </div>
              <button
                type="button"
                :disabled="updatingKey === line.key"
                class="flex-shrink-0 cursor-pointer text-xs tracking-wide text-light-charcoal underline transition-colors hover:text-black"
                @click="removeLine(line)"
              >
                Remove
              </button>
            </div>

            <p v-if="line.issue" class="mt-2 text-xs tracking-wide text-red">
              {{ line.issue }}
              <button
                v-if="line.stock > 0 && line.stock < line.quantity"
                type="button"
                :disabled="updatingKey === line.key"
                class="ml-1 cursor-pointer underline transition-colors hover:text-black"
                @click="updateQuantity(line, line.stock)"
              >
                Change to {{ line.stock }}
              </button>
            </p>
            <p v-else-if="atStockLimit(line)" class="mt-2 text-xs tracking-wide text-light-charcoal">
              Max quantity · {{ line.stock }} in stock
            </p>
            <p v-else-if="line.stock !== null && line.stock <= 5" class="mt-2 text-xs tracking-wide text-red">
              Only {{ line.stock }} left
            </p>

            <div class="mt-3 flex items-center justify-between">
              <div class="flex items-center rounded-full border border-stroke">
                <button
                  type="button"
                  :disabled="line.quantity <= 1 || updatingKey === line.key"
                  aria-label="Decrease quantity"
                  class="flex size-8 cursor-pointer items-center justify-center text-light-charcoal transition-colors hover:text-black disabled:opacity-30"
                  @click="changeQuantity(line, -1)"
                >
                  −
                </button>
                <span class="w-8 text-center text-sm">{{ line.quantity }}</span>
                <button
                  type="button"
                  :disabled="updatingKey === line.key || !line.available || atStockLimit(line)"
                  aria-label="Increase quantity"
                  class="flex size-8 cursor-pointer items-center justify-center text-light-charcoal transition-colors hover:text-black disabled:opacity-30"
                  @click="changeQuantity(line, 1)"
                >
                  +
                </button>
              </div>

              <div class="text-right">
                <p class="text-sm font-medium tracking-wider uppercase">{{ formatPrice(line.lineTotal) }}</p>
                <p v-if="line.quantity > 1" class="text-xs text-light-charcoal">
                  {{ formatPrice(line.price) }} each
                </p>
              </div>
            </div>
          </div>
        </div>

        <RouterLink
          to="/collection"
          class="px-1 text-xs tracking-wide text-light-charcoal underline transition-colors hover:text-black"
        >
          ← Continue shopping
        </RouterLink>
      </div>

      <!-- SUMMARY -->
      <div class="lg:col-span-1">
        <div
          class="rounded-[var(--radius)] bg-white p-6 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]"
        >
          <h2 class="mb-5 font-mono text-xs tracking-widest uppercase">Order summary</h2>

          <!-- Promo code -->
          <div class="mb-5">
            <div v-if="cart.appliedCoupon" class="flex items-center justify-between rounded-xl bg-green/10 p-3">
              <div>
                <p class="text-xs font-medium tracking-wider text-green uppercase">
                  {{ cart.appliedCoupon.code }}
                </p>
                <p class="text-xs text-light-charcoal">
                  Saves
                  {{
                    cart.appliedCoupon.type === 'percent'
                      ? cart.appliedCoupon.value + '%'
                      : formatPrice(cart.appliedCoupon.value)
                  }}
                </p>
              </div>
              <button
                type="button"
                class="cursor-pointer text-xs text-light-charcoal underline hover:text-black"
                @click="removeCoupon"
              >
                Remove
              </button>
            </div>

            <form v-else class="flex gap-2" @submit.prevent="applyCoupon">
              <input
                v-model="couponCode"
                type="text"
                placeholder="Promo code"
                class="field min-w-0 flex-1 uppercase"
              />
              <button
                type="submit"
                :disabled="applyingCoupon || !couponCode.trim()"
                class="btn btn-outline-black"
              >
                {{ applyingCoupon ? '…' : 'Apply' }}
              </button>
            </form>
            <p v-if="couponError" class="mt-2 text-xs text-red">{{ couponError }}</p>
          </div>

          <!-- Totals -->
          <div class="grid gap-2 border-t border-stroke pt-4 text-sm">
            <div class="flex justify-between">
              <span class="text-light-charcoal">Subtotal</span>
              <span>{{ formatPrice(cart.subtotal) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-light-charcoal">Shipping</span>
              <span>{{ cart.shippingFee === 0 ? 'Free' : formatPrice(cart.shippingFee) }}</span>
            </div>
            <div v-if="cart.discount > 0" class="flex justify-between text-green">
              <span>Discount</span>
              <span>−{{ formatPrice(cart.discount) }}</span>
            </div>
            <div class="mt-3 flex justify-between border-t border-stroke pt-3 text-sm font-medium tracking-wider uppercase">
              <span>Total</span>
              <span>{{ formatPrice(cart.total) }}</span>
            </div>
          </div>

          <p v-if="freeShippingGap > 0" class="mt-4 rounded-xl bg-natural-white-25 p-3 text-xs text-light-charcoal">
            Add <span class="font-medium text-black">{{ formatPrice(freeShippingGap) }}</span> more for free
            ground shipping.
          </p>

          <button
            type="button"
            :disabled="cart.hasUnavailableItems"
            class="btn btn-secondary btn-large mt-5 w-full"
            @click="goToCheckout"
          >
            Checkout
          </button>

          <p v-if="cart.hasUnavailableItems" class="mt-3 text-center text-xs text-red">
            Fix the sold-out or over-stock items to continue.
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
