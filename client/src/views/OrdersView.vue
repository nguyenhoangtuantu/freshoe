<template>
  <div class="page mx-auto max-w-5xl pb-16">
    <!-- Header -->
    <div class="mb-8 text-center">
      <p class="mb-2 font-mono text-xs tracking-widest text-light-charcoal uppercase">My Orders</p>
      <h1 class="font-serif text-2xl md:text-3xl">Đơn hàng của tôi</h1>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-4 gap-8">
      <!-- Sidebar -->
      <aside class="lg:col-span-1">
        <!-- Mobile Tabs -->
        <div class="flex overflow-x-auto border-b border-stroke lg:hidden">
          <RouterLink
            to="/profile"
            class="whitespace-nowrap border-b-2 border-transparent px-4 py-3 text-light-charcoal hover:text-black"
          >
            Tài khoản
          </RouterLink>
          <RouterLink
            to="/orders"
            class="whitespace-nowrap border-b-2 border-black px-4 py-3 font-medium text-black"
          >
            Đơn hàng của tôi
          </RouterLink>
        </div>

        <!-- Desktop Sidebar -->
        <div class="hidden space-y-1 lg:block">
          <RouterLink
            to="/profile"
            class="block border-l-2 border-transparent py-2 pl-4 text-light-charcoal hover:border-black hover:text-black"
          >
            Tài khoản
          </RouterLink>
          <RouterLink
            to="/orders"
            class="block border-l-2 border-black py-2 pl-4 font-medium text-black"
          >
            Đơn hàng của tôi
          </RouterLink>
        </div>
      </aside>

      <!-- Content -->
      <div class="lg:col-span-3">
        <!-- Status Tabs -->
        <div class="flex gap-2 overflow-x-auto pb-4 mb-6">
          <button
            v-for="tab in tabs"
            :key="tab.value"
            @click="setStatus(tab.value)"
            class="btn whitespace-nowrap px-4 py-2 text-sm"
            :class="statusFilter === tab.value ? 'btn-secondary' : 'btn-outline-black'"
          >
            {{ tab.label }}
          </button>
        </div>

        <LoadingSpinner v-if="loading" />

        <template v-else>
          <!-- Empty State -->
          <div v-if="orders.length === 0" class="rounded-[var(--radius)] bg-white p-12 text-center shadow-sm border border-stroke">
            <p class="text-light-charcoal mb-6">Bạn chưa có đơn hàng nào.</p>
            <RouterLink to="/collection" class="btn btn-secondary inline-block">Tiếp tục mua sắm</RouterLink>
          </div>

          <!-- Orders List -->
          <div v-else class="space-y-6">
            <div
              v-for="order in orders"
              :key="order.id"
              class="rounded-[var(--radius)] bg-white p-6 shadow-sm border border-stroke flex flex-col gap-4"
            >
              <!-- Header -->
              <div class="flex flex-wrap items-center justify-between gap-4 border-b border-stroke pb-4">
                <div>
                  <div class="font-mono text-sm tracking-widest uppercase text-charcoal">{{ order.orderNumber }}</div>
                  <div class="text-xs text-light-charcoal mt-1">{{ formatDate(order.createdAt) }}</div>
                </div>
                <OrderStatusBadge :status="order.status" />
              </div>

              <!-- Items Thumbnails -->
              <div class="flex items-center gap-3">
                <div class="flex items-center gap-2">
                  <template v-for="(item, index) in order.items.slice(0, 3)" :key="item.id">
                    <div class="w-12 h-12 rounded-lg bg-natural-white overflow-hidden border border-stroke shrink-0">
                      <img :src="item.productImage" :alt="item.productTitle" class="w-full h-full object-cover" />
                    </div>
                  </template>
                  <div v-if="order.items.length > 3" class="w-12 h-12 rounded-lg bg-natural-white flex items-center justify-center text-xs font-mono text-light-charcoal shrink-0 border border-stroke">
                    +{{ order.items.length - 3 }}
                  </div>
                </div>
                <div class="ml-auto text-sm text-light-charcoal">
                  {{ order.itemCount }} sản phẩm
                </div>
              </div>

              <!-- Footer -->
              <div class="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-stroke">
                <div class="font-bold text-lg text-charcoal">
                  {{ formatPrice(order.total) }}
                </div>
                <RouterLink :to="`/orders/${order.id}`" class="btn btn-outline-black text-sm px-4 py-2">
                  Xem chi tiết
                </RouterLink>
              </div>
            </div>

            <!-- Pagination -->
            <div v-if="totalPages > 1" class="mt-8 flex justify-center">
              <Pagination
                :current-page="currentPage"
                :total-pages="totalPages"
                @update:currentPage="handlePageChange"
              />
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import Pagination from '@/components/ui/Pagination.vue'
import OrderStatusBadge from '@/components/order/OrderStatusBadge.vue'
import api from '@/composables/useApi'
import { formatPrice, formatDate } from '@/composables/useFormat'
import { useToast } from '@/composables/useToast'

const route = useRoute()
const router = useRouter()
const toast = useToast()

const loading = ref(false)
const orders = ref([])
const currentPage = ref(Number(route.query.page) || 1)
const totalPages = ref(1)
const statusFilter = ref(route.query.status || '')

const tabs = [
  { label: 'Tất cả', value: '' },
  { label: 'Chờ xử lý', value: 'pending' },
  { label: 'Đã xác nhận', value: 'confirmed' },
  { label: 'Đang giao', value: 'shipping' },
  { label: 'Đã giao', value: 'delivered' },
  { label: 'Đã hủy', value: 'cancelled' }
]

const fetchOrders = async () => {
  loading.value = true
  try {
    const params = {
      page: currentPage.value,
      limit: 10
    }
    if (statusFilter.value) {
      params.status = statusFilter.value
    }
    
    const { data } = await api.get('/orders', { params })
    orders.value = data.orders || []
    totalPages.value = data.pagination?.totalPages || 1
  } catch (error) {
    console.error('Failed to fetch orders:', error)
    toast.error('Không thể tải danh sách đơn hàng')
    orders.value = []
  } finally {
    loading.value = false
  }
}

const setStatus = (status) => {
  statusFilter.value = status
  currentPage.value = 1
  updateUrl()
}

const handlePageChange = (page) => {
  currentPage.value = page
  updateUrl()
}

const updateUrl = () => {
  const query = { page: currentPage.value }
  if (statusFilter.value) {
    query.status = statusFilter.value
  }
  router.push({ query })
}

// Re-fetch when route query changes
watch(
  () => route.query,
  (newQuery) => {
    const newPage = Number(newQuery.page) || 1
    const newStatus = newQuery.status || ''
    
    // Only fetch if parameters actually changed
    if (newPage !== currentPage.value || newStatus !== statusFilter.value) {
      currentPage.value = newPage
      statusFilter.value = newStatus
      fetchOrders()
    }
  }
)

onMounted(() => {
  fetchOrders()
})
</script>
