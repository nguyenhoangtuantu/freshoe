<template>
  <div class="page mx-auto max-w-5xl pb-12">
    <!-- Back Link -->
    <div class="mb-6">
      <router-link to="/orders" class="text-sm text-light-charcoal hover:text-black transition-colors flex items-center gap-1">
        <span>&larr;</span> Đơn hàng của tôi
      </router-link>
    </div>

    <div v-if="loading" class="flex justify-center py-20">
      <LoadingSpinner class="w-8 h-8 text-charcoal" />
    </div>

    <div v-else-if="error" class="text-center py-20">
      <p class="text-red font-medium">{{ error }}</p>
      <router-link to="/orders" class="btn btn-outline-black mt-6 inline-block">
        Quay lại danh sách
      </router-link>
    </div>

    <div v-else-if="order" class="space-y-8">
      <!-- Header -->
      <div class="border-b border-stroke pb-6">
        <div class="font-mono text-xs tracking-widest uppercase text-light-charcoal mb-2">
          {{ order.orderNumber }}
        </div>
        <div class="flex flex-wrap items-center gap-4">
          <h1 class="font-serif text-3xl">Chi tiết đơn hàng</h1>
          <OrderStatusBadge :status="order.status" />
        </div>
      </div>

      <!-- Main Layout -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <!-- Main Content Column -->
        <div class="lg:col-span-2 space-y-6">
          <!-- Items Section -->
          <div class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="font-serif text-xl mb-6">Sản phẩm</h2>
            <div class="space-y-6">
              <div v-for="item in order.items" :key="item.id" class="flex items-start gap-4">
                <!-- Product Image -->
                <router-link 
                  v-if="item.handle" 
                  :to="`/product/${item.handle}`"
                  class="shrink-0"
                >
                  <img :src="item.productImage" :alt="item.productTitle" class="w-16 h-16 object-cover rounded-lg bg-natural-white border border-stroke" />
                </router-link>
                <div v-else class="shrink-0">
                  <img :src="item.productImage" :alt="item.productTitle" class="w-16 h-16 object-cover rounded-lg bg-natural-white border border-stroke" />
                </div>
                
                <!-- Product Info -->
                <div class="flex-1 min-w-0">
                  <router-link 
                    v-if="item.handle" 
                    :to="`/product/${item.handle}`"
                    class="font-medium text-black hover:underline truncate block"
                  >
                    {{ item.productTitle }}
                  </router-link>
                  <span v-else class="font-medium text-black truncate block">
                    {{ item.productTitle }}
                  </span>
                  <div class="text-sm text-light-charcoal mt-1">
                    Size: {{ item.size }} &bull; SL: {{ item.quantity }}
                  </div>
                </div>

                <!-- Price -->
                <div class="text-right font-medium">
                  {{ formatPrice(item.lineTotal) }}
                </div>
              </div>
            </div>
          </div>

          <!-- Shipping Address -->
          <div class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="font-serif text-xl mb-4">Địa chỉ giao hàng</h2>
            <div class="text-sm space-y-1">
              <p class="font-medium text-black">{{ order.shippingAddress?.name }}</p>
              <p class="text-light-charcoal">{{ order.shippingAddress?.phone }}</p>
              <p class="text-light-charcoal mt-2">{{ formatAddress(order.shippingAddress) }}</p>
            </div>
          </div>

          <!-- Order Note -->
          <div v-if="order.note" class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="font-serif text-xl mb-4">Ghi chú</h2>
            <p class="text-sm text-light-charcoal whitespace-pre-wrap">{{ order.note }}</p>
          </div>
        </div>

        <!-- Sidebar Column -->
        <div class="lg:col-span-1">
          <div class="rounded-[var(--radius)] bg-white p-6 sticky top-6">
            <h2 class="font-serif text-xl mb-6">Tổng quan</h2>
            
            <!-- Summary Lines -->
            <div class="space-y-3 text-sm border-b border-stroke pb-6 mb-6">
              <div class="flex justify-between text-light-charcoal">
                <span>Tạm tính</span>
                <span>{{ formatPrice(order.subtotal) }}</span>
              </div>
              <div class="flex justify-between text-light-charcoal">
                <span>Phí giao hàng</span>
                <span>{{ order.shippingFee === 0 ? 'Miễn phí' : formatPrice(order.shippingFee) }}</span>
              </div>
              <div v-if="order.discount > 0" class="flex justify-between text-green">
                <span>Giảm giá <span v-if="order.couponCode" class="uppercase">({{ order.couponCode }})</span></span>
                <span>-{{ formatPrice(order.discount) }}</span>
              </div>
              <div class="flex justify-between text-lg font-medium text-black pt-3 border-t border-stroke mt-3">
                <span>Tổng cộng</span>
                <span>{{ formatPrice(order.total) }}</span>
              </div>
            </div>

            <!-- Additional Info -->
            <div class="space-y-4 text-sm mb-6">
              <div>
                <span class="block text-light-charcoal mb-1 text-xs uppercase tracking-widest font-mono">Phương thức thanh toán</span>
                <span class="font-medium">{{ paymentMethodLabel(order.paymentMethod) }}</span>
              </div>
              <div>
                <span class="block text-light-charcoal mb-1 text-xs uppercase tracking-widest font-mono">Ngày đặt hàng</span>
                <span class="font-medium">{{ formatDateTime(order.createdAt) }}</span>
              </div>
            </div>

            <!-- Actions -->
            <div v-if="order.status === 'pending'" class="mt-6 pt-6 border-t border-stroke">
              <button 
                @click="confirmCancel"
                :disabled="cancelling"
                class="btn btn-outline-black w-full !text-red !border-red hover:!bg-red/5"
              >
                {{ cancelling ? 'Đang hủy...' : 'Hủy đơn hàng' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import api from '@/composables/useApi'
import { useToast } from '@/composables/useToast'
import { formatPrice, formatDateTime, paymentMethodLabel, formatAddress } from '@/composables/useFormat'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import OrderStatusBadge from '@/components/order/OrderStatusBadge.vue'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const order = ref(null)
const loading = ref(true)
const error = ref('')
const cancelling = ref(false)

const fetchOrder = async () => {
  loading.value = true
  error.value = ''
  try {
    const { data } = await api.get(`/orders/${route.params.id}`)
    order.value = data.order
  } catch (err) {
    console.error('Error fetching order details:', err)
    error.value = 'Không tìm thấy đơn hàng hoặc có lỗi xảy ra.'
  } finally {
    loading.value = false
  }
}

const confirmCancel = async () => {
  if (!window.confirm('Bạn có chắc chắn muốn hủy đơn hàng này không?')) return

  cancelling.value = true
  try {
    await api.put(`/orders/${route.params.id}/cancel`)
    toast.success('Đã hủy đơn hàng thành công')
    // Refresh order details
    await fetchOrder()
  } catch (err) {
    console.error('Error cancelling order:', err)
    toast.error('Không thể hủy đơn hàng. Vui lòng thử lại.')
  } finally {
    cancelling.value = false
  }
}

onMounted(() => {
  fetchOrder()
})
</script>
