<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import api from '@/composables/useApi'
import { useAuthStore } from '@/stores/authStore'
import { useCartStore } from '@/stores/cartStore'
import { useToast } from '@/composables/useToast'
import { formatPrice } from '@/composables/useFormat'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'

const auth = useAuthStore()
const cart = useCartStore()
const toast = useToast()

// Guests have to pick "continue as guest" before the form appears.
// Signed-in shoppers go straight to it.
const guestConfirmed = ref(false)
const showForm = computed(() => auth.isLoggedIn || guestConfirmed.value)

const submitting = ref(false)
const error = ref('')
const placedOrder = ref(null)
const guestEmail = ref('')

const contact = reactive({ name: '', email: '', phone: '' })
const address = reactive({
  name: '',
  phone: '',
  street: '',
  ward: '',
  district: '',
  city: '',
})
const paymentMethod = ref('cod')
const note = ref('')

// Line items — same guest/DB shape merge as CartView
const lines = computed(() =>
  cart.items.map((i) => {
    const isDbItem = !!i.product
    return {
      key: isDbItem ? `db-${i.cartItemId}` : `local-${i.productId}-${i.size}`,
      title: isDbItem ? i.product.title : i.title,
      image: isDbItem ? i.product.images?.[0]?.url : i.image,
      size: i.size,
      quantity: i.quantity,
      lineTotal: isDbItem ? i.lineTotal : Number(i.price || 0) * i.quantity,
    }
  }),
)

function prefillFromProfile() {
  if (!auth.user) return
  address.name = address.name || auth.user.name || ''
  address.phone = address.phone || auth.user.phone || ''
  const saved = auth.user.address
  if (saved && typeof saved === 'object') {
    address.street = address.street || saved.street || ''
    address.ward = address.ward || saved.ward || ''
    address.district = address.district || saved.district || ''
    address.city = address.city || saved.city || ''
  }
}

async function submitOrder() {
  error.value = ''
  submitting.value = true

  const payload = {
    shippingAddress: { ...address },
    paymentMethod: paymentMethod.value,
    couponCode: cart.appliedCoupon?.code || undefined,
    note: note.value || undefined,
  }

  try {
    let data
    if (auth.isLoggedIn) {
      // Cart comes from the DB, so no items are sent
      ;({ data } = await api.post('/orders', payload))
    } else {
      ;({ data } = await api.post('/orders/guest', {
        ...payload,
        items: cart.guestOrderItems,
        contact: { ...contact },
      }))
      guestEmail.value = data.guestEmail || contact.email
    }

    placedOrder.value = data.order

    // After ordering the cart is cleared server-side (user) or no longer needed (guest)
    if (auth.isLoggedIn) {
      await cart.fetchCart()
    } else {
      cart.clearLocalCart()
    }
    cart.clearCoupon()

    toast.success('Order placed.')
    window.scrollTo({ top: 0 })
  } catch (e) {
    error.value = e.response?.data?.error || 'We could not place that order. Please try again.'
    // Stock ran out mid-checkout -> reload the cart so the shopper sees it
    if (e.response?.data?.code === 'OUT_OF_STOCK') {
      await cart.loadCart()
    }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await cart.loadCart()
  prefillFromProfile()
})
</script>

<template>
  <div class="page mx-auto max-w-5xl pb-12">
    <!-- ========== ORDER CONFIRMED ========== -->
    <div v-if="placedOrder" class="mx-auto max-w-xl py-10 text-center">
      <div class="mx-auto mb-6 flex size-16 items-center justify-center rounded-full bg-green/10 text-3xl text-green">
        ✓
      </div>
      <h1 class="mb-3 font-serif text-2xl md:text-3xl">Order confirmed</h1>
      <p class="mb-6 text-sm text-light-charcoal">
        Your order number is
        <span class="font-medium tracking-wider text-black uppercase">{{ placedOrder.orderNumber }}</span>
      </p>

      <div class="mb-6 grid gap-2 rounded-[var(--radius)] bg-white p-6 text-left text-sm">
        <div class="flex justify-between">
          <span class="text-light-charcoal">Total</span>
          <span class="font-medium tracking-wider uppercase">{{ formatPrice(placedOrder.total) }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-light-charcoal">Payment</span>
          <span>{{ placedOrder.paymentMethod === 'cod' ? 'Cash on delivery' : 'Bank transfer' }}</span>
        </div>
        <div class="flex justify-between">
          <span class="text-light-charcoal">Items</span>
          <span>{{ placedOrder.items?.length || 0 }}</span>
        </div>
      </div>

      <!-- Guest: remind them how to look the order up later -->
      <div v-if="!auth.isLoggedIn" class="mb-6 rounded-[var(--radius)] bg-natural-white p-5 text-left text-sm">
        <p class="mb-2 font-mono text-xs tracking-widest uppercase">Keep this for order lookup</p>
        <p class="leading-relaxed text-light-charcoal">
          Use order number <span class="font-medium text-black">{{ placedOrder.orderNumber }}</span> together with
          <span class="font-medium text-black">{{ guestEmail }}</span> to check its status any time.
        </p>
        <p class="mt-2 text-light-charcoal">
          Create an account with that same email and every past order shows up in your history automatically.
        </p>
      </div>

      <div class="flex flex-col justify-center gap-3 sm:flex-row">
        <RouterLink v-if="auth.isLoggedIn" :to="`/orders/${placedOrder.id}`" class="btn btn-secondary btn-large">
          View Order
        </RouterLink>
        <RouterLink v-else to="/order-lookup" class="btn btn-secondary btn-large">
          Track Order
        </RouterLink>
        <RouterLink to="/collection" class="btn btn-outline-black btn-large">Continue Shopping</RouterLink>
      </div>
    </div>

    <!-- ========== EMPTY CART ========== -->
    <div
      v-else-if="cart.isEmpty && !cart.loading && !cart.refreshing"
      class="rounded-[var(--radius)] bg-white py-20 text-center"
    >
      <p class="mb-6 font-serif text-2xl">Your cart is empty</p>
      <RouterLink to="/collection" class="btn btn-secondary btn-large mx-auto w-fit">Shop Now</RouterLink>
    </div>

    <template v-else>
      <div class="mb-6">
        <p class="mb-2 font-mono text-xs tracking-widest text-light-charcoal uppercase">Last step</p>
        <h1 class="font-serif text-2xl md:text-3xl">Checkout</h1>
      </div>

      <LoadingSpinner v-if="cart.loading || cart.refreshing" />

      <!-- ========== SIGN-IN NUDGE (OPTIONAL) ========== -->
      <div v-else-if="!showForm" class="mx-auto max-w-lg">
        <div class="rounded-[var(--radius)] bg-white p-8 text-center">
          <h2 class="mb-2 font-serif text-xl">How would you like to continue?</h2>
          <p class="mb-6 text-sm text-light-charcoal">
            Sign in to save your order history and prefill your address — or check out right now without an account.
          </p>

          <div class="grid gap-3">
            <RouterLink to="/login?redirect=/checkout" class="btn btn-secondary btn-large w-full">
              Sign In to Save History
            </RouterLink>
            <button type="button" class="btn btn-outline-black btn-large w-full" @click="guestConfirmed = true">
              Continue as Guest
            </button>
          </div>

          <p class="mt-5 text-xs text-light-charcoal">
            Guest orders can still be tracked with your order number and email.
          </p>
        </div>
      </div>

      <!-- ========== CHECKOUT FORM ========== -->
      <form v-else class="grid grid-cols-1 gap-2.5 lg:grid-cols-3" @submit.prevent="submitOrder">
        <div class="grid content-start gap-2.5 lg:col-span-2">
          <div v-if="error" class="rounded-xl bg-red/10 p-4 text-sm text-red">
            {{ error }}
          </div>

          <!-- Contact (guests only) -->
          <section v-if="!auth.isLoggedIn" class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="mb-5 font-mono text-xs tracking-widest uppercase">Contact</h2>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Full name <span class="text-red">*</span>
                </label>
                <input v-model="contact.name" type="text" required maxlength="100" class="field" />
              </div>
              <div>
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Email <span class="text-red">*</span>
                </label>
                <input
                  v-model="contact.email"
                  type="email"
                  required
                  class="field"
                  placeholder="Used to look your order up later"
                />
              </div>
              <div>
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Phone <span class="text-red">*</span>
                </label>
                <input v-model="contact.phone" type="tel" required maxlength="20" class="field" />
              </div>
            </div>
          </section>

          <!-- Shipping address -->
          <section class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="mb-5 font-mono text-xs tracking-widest uppercase">Shipping address</h2>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Recipient <span class="text-red">*</span>
                </label>
                <input v-model="address.name" type="text" required class="field" />
              </div>
              <div>
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Phone <span class="text-red">*</span>
                </label>
                <input v-model="address.phone" type="tel" required class="field" />
              </div>
              <div class="sm:col-span-2">
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Street address <span class="text-red">*</span>
                </label>
                <input v-model="address.street" type="text" required class="field" placeholder="Number and street" />
              </div>
              <div class="sm:col-span-2">
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  Apartment, suite, etc.
                </label>
                <input v-model="address.ward" type="text" class="field" />
              </div>
              <div>
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">
                  City <span class="text-red">*</span>
                </label>
                <input v-model="address.city" type="text" required class="field" />
              </div>
              <div>
                <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">State / Province</label>
                <input v-model="address.district" type="text" class="field" />
              </div>
            </div>
          </section>

          <!-- Payment -->
          <section class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="mb-5 font-mono text-xs tracking-widest uppercase">Payment method</h2>
            <div class="grid gap-3">
              <label
                class="flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors"
                :class="paymentMethod === 'cod' ? 'border-black' : 'border-stroke'"
              >
                <input v-model="paymentMethod" type="radio" value="cod" class="checkbox size-4 rounded-full" />
                <div>
                  <p class="text-xs font-medium tracking-wider uppercase">Cash on delivery</p>
                  <p class="text-xs text-light-charcoal">Pay the courier when your order arrives</p>
                </div>
              </label>
              <label
                class="flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors"
                :class="paymentMethod === 'bank_transfer' ? 'border-black' : 'border-stroke'"
              >
                <input v-model="paymentMethod" type="radio" value="bank_transfer" class="checkbox size-4 rounded-full" />
                <div>
                  <p class="text-xs font-medium tracking-wider uppercase">Bank transfer</p>
                  <p class="text-xs text-light-charcoal">Transfer details are emailed after you order</p>
                </div>
              </label>
            </div>
          </section>

          <!-- Note -->
          <section class="rounded-[var(--radius)] bg-white p-6">
            <label class="mb-1.5 block font-mono text-xs tracking-widest uppercase">Order note (optional)</label>
            <textarea
              v-model="note"
              rows="3"
              maxlength="500"
              class="field mt-3 resize-none"
              placeholder="Delivery instructions, call before arriving…"
            ></textarea>
          </section>
        </div>

        <!-- SUMMARY -->
        <div class="lg:col-span-1">
          <div
            class="rounded-[var(--radius)] bg-white p-6 lg:sticky lg:top-[calc(var(--header-height)+var(--header-inset)+0.75rem)]"
          >
            <h2 class="mb-4 font-mono text-xs tracking-widest uppercase">Order ({{ cart.itemCount }})</h2>

            <div class="mb-4 grid max-h-64 gap-3 overflow-y-auto">
              <div v-for="line in lines" :key="line.key" class="flex gap-3">
                <div class="size-12 flex-shrink-0 overflow-hidden rounded-lg bg-natural-white-25">
                  <img v-if="line.image" :src="line.image" :alt="line.title" class="size-full object-cover" />
                </div>
                <div class="min-w-0 flex-1 text-xs">
                  <p class="truncate font-medium tracking-wider uppercase">{{ line.title }}</p>
                  <p class="text-light-charcoal">Size {{ line.size }} × {{ line.quantity }}</p>
                </div>
                <span class="text-xs font-medium">{{ formatPrice(line.lineTotal) }}</span>
              </div>
            </div>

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
                <span>Discount ({{ cart.appliedCoupon?.code }})</span>
                <span>−{{ formatPrice(cart.discount) }}</span>
              </div>
              <div
                class="mt-3 flex justify-between border-t border-stroke pt-3 text-sm font-medium tracking-wider uppercase"
              >
                <span>Total</span>
                <span>{{ formatPrice(cart.total) }}</span>
              </div>
            </div>

            <button
              type="submit"
              :disabled="submitting || cart.isEmpty || cart.hasUnavailableItems"
              class="btn btn-secondary btn-large mt-5 w-full"
            >
              {{ submitting ? 'Placing order…' : 'Place Order' }}
            </button>

            <RouterLink
              to="/cart"
              class="mt-4 block text-center text-xs tracking-wide text-light-charcoal underline hover:text-black"
            >
              ← Back to cart
            </RouterLink>
          </div>
        </div>
      </form>
    </template>
  </div>
</template>
