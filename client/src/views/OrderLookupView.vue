<template>
  <div class="page mx-auto max-w-md pb-16">
    <div class="rounded-[var(--radius)] bg-white p-8">
      <div v-if="!order">
        <p class="mb-2 text-center font-mono text-xs tracking-widest text-light-charcoal uppercase">Order Lookup</p>
        <h1 class="mb-8 text-center font-serif text-2xl md:text-3xl">Tra cứu đơn hàng</h1>

        <div v-if="errorMsg" class="mb-6 rounded-xl bg-red/10 p-3 text-sm text-red">
          {{ errorMsg }}
        </div>

        <form class="grid gap-4" @submit.prevent="lookupOrder">
          <div>
            <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">Mã đơn hàng</label>
            <input v-model="form.orderNumber" class="field" placeholder="ORD-XXXXXXXX-XXXXXX" required />
          </div>
          <div>
            <label class="mb-1.5 block text-xs tracking-wide text-light-charcoal">Email</label>
            <input v-model="form.email" type="email" class="field" placeholder="Email bạn đã dùng khi đặt hàng" required />
          </div>
          
          <button type="submit" class="btn btn-secondary btn-large mt-2 w-full flex items-center justify-center gap-2" :disabled="loading">
            <LoadingSpinner v-if="loading" class="h-4 w-4" />
            <span>Tra cứu</span>
          </button>
        </form>

        <div class="mt-8 text-center text-sm text-light-charcoal">
          Đã có tài khoản?
          <RouterLink to="/login" class="text-charcoal underline underline-offset-4 hover:text-black">
            Đăng nhập
          </RouterLink>
        </div>
      </div>

      <div v-else>
        <!-- Success Header -->
        <div class="mb-8 text-center">
          <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green text-white">
            <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 class="font-serif text-2xl">Đã tìm thấy đơn hàng</h2>
          <p class="mt-1 text-sm text-light-charcoal">Chi tiết đơn hàng của bạn</p>
        </div>

        <!-- Order Summary -->
        <div class="mb-6 space-y-4">
          <div class="flex items-center justify-between">
            <span class="text-sm text-light-charcoal">Mã đơn hàng</span>
            <span class="font-medium">{{ order.orderNumber }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-sm text-light-charcoal">Ngày đặt</span>
            <span class="text-sm">{{ formatDateTime(order.createdAt) }}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-sm text-light-charcoal">Trạng thái</span>
            <OrderStatusBadge :status="order.status" />
          </div>
        </div>

        <!-- Items -->
        <div class="mb-6 space-y-4 border-y border-stroke py-4">
          <h3 class="font-mono text-xs tracking-widest text-light-charcoal uppercase">Sản phẩm</h3>
          <div v-for="item in order.items" :key="item.id" class="flex gap-4">
            <img :src="item.productImage" :alt="item.productTitle" class="h-16 w-16 rounded-lg object-cover bg-natural-white-25" />
            <div class="flex-1 min-w-0">
              <div class="text-sm font-medium truncate">{{ item.productTitle }}</div>
              <div class="text-xs text-light-charcoal">
                Size: {{ item.size }} &bull; SL: {{ item.quantity }}
              </div>
              <div class="mt-1 text-sm">
                {{ formatPrice(item.price) }} × {{ item.quantity }}
              </div>
            </div>
            <div class="text-sm font-medium">
              {{ formatPrice(item.lineTotal) }}
            </div>
          </div>
        </div>

        <!-- Order Totals -->
        <div class="mb-6 space-y-2">
          <div class="flex justify-between text-sm">
            <span class="text-light-charcoal">Tạm tính</span>
            <span>{{ formatPrice(order.subtotal) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-light-charcoal">Phí vận chuyển</span>
            <span>{{ formatPrice(order.shippingFee) }}</span>
          </div>
          <div v-if="order.discount > 0" class="flex justify-between text-sm text-green">
            <span>Giảm giá</span>
            <span>-{{ formatPrice(order.discount) }}</span>
          </div>
          <div class="flex justify-between border-t border-stroke pt-2 font-medium">
            <span>Tổng cộng</span>
            <span>{{ formatPrice(order.total) }}</span>
          </div>
          <div class="flex justify-between text-sm">
            <span class="text-light-charcoal">Phương thức thanh toán</span>
            <span>{{ paymentMethodLabel(order.paymentMethod) }}</span>
          </div>
        </div>

        <!-- Shipping Info -->
        <div v-if="order.shippingAddress" class="mb-8 rounded-xl bg-natural-white-25 p-4 text-sm">
          <h3 class="mb-2 font-medium">Thông tin giao hàng</h3>
          <p class="text-light-charcoal">{{ order.shippingAddress.name }} - {{ order.shippingAddress.phone }}</p>
          <p class="text-light-charcoal">{{ formatAddress(order.shippingAddress) }}</p>
        </div>

        <button type="button" class="btn btn-outline-black w-full" @click="resetForm">
          Tìm đơn khác
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import api from '@/composables/useApi'
import { formatPrice, formatDateTime, paymentMethodLabel, formatAddress } from '@/composables/useFormat'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import OrderStatusBadge from '@/components/order/OrderStatusBadge.vue'

const form = ref({
  orderNumber: '',
  email: ''
})

const loading = ref(false)
const errorMsg = ref('')
const order = ref(null)

const lookupOrder = async () => {
  if (!form.value.orderNumber || !form.value.email) return

  loading.value = true
  errorMsg.value = ''
  
  try {
    const { data } = await api.get('/orders/lookup', {
      params: {
        orderNumber: form.value.orderNumber,
        email: form.value.email
      }
    })
    order.value = data.order
  } catch (err) {
    if (err.response?.status === 404) {
      errorMsg.value = 'Không tìm thấy đơn hàng. Vui lòng kiểm tra lại mã đơn hàng và email.'
    } else {
      errorMsg.value = err.response?.data?.error || 'Đã có lỗi xảy ra. Vui lòng thử lại sau.'
    }
  } finally {
    loading.value = false
  }
}

const resetForm = () => {
  order.value = null
  form.value = {
    orderNumber: '',
    email: ''
  }
  errorMsg.value = ''
}
</script>
