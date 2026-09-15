<script setup>
import { ref, onMounted } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/composables/useToast'
import { formatDate } from '@/composables/useFormat'

const auth = useAuthStore()
const toast = useToast()

const isSaving = ref(false)
const errorMsg = ref('')

const form = ref({
  name: '',
  phone: '',
  address: {
    street: '',
    ward: '',
    district: '',
    city: ''
  }
})

onMounted(() => {
  if (auth.user) {
    form.value.name = auth.user.name || ''
    form.value.phone = auth.user.phone || ''
    if (auth.user.address) {
      form.value.address.street = auth.user.address.street || ''
      form.value.address.ward = auth.user.address.ward || ''
      form.value.address.district = auth.user.address.district || ''
      form.value.address.city = auth.user.address.city || ''
    }
  }
})

const handleSave = async () => {
  try {
    isSaving.value = true
    errorMsg.value = ''
    await auth.updateProfile({
      name: form.value.name,
      phone: form.value.phone,
      address: form.value.address
    })
    toast.success('Đã cập nhật thông tin thành công')
  } catch (err) {
    errorMsg.value = err.response?.data?.message || 'Có lỗi xảy ra khi lưu thông tin.'
    toast.error('Cập nhật thất bại')
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div class="page mx-auto max-w-5xl pb-16">
    <div class="mb-8 text-center">
      <p class="mb-2 font-mono text-xs tracking-widest text-light-charcoal uppercase">Account</p>
      <h1 class="font-serif text-2xl md:text-3xl">Tài khoản</h1>
    </div>

    <div class="grid grid-cols-1 gap-8 lg:grid-cols-4">
      <!-- Sidebar / Tabs Navigation -->
      <div class="col-span-1">
        <!-- Mobile Tabs -->
        <div class="flex overflow-x-auto border-b border-stroke lg:hidden">
          <RouterLink
            to="/profile"
            class="whitespace-nowrap border-b-2 border-black px-4 py-3 font-medium text-black"
          >
            Tài khoản
          </RouterLink>
          <RouterLink
            to="/orders"
            class="whitespace-nowrap border-b-2 border-transparent px-4 py-3 text-light-charcoal hover:text-black"
          >
            Đơn hàng của tôi
          </RouterLink>
        </div>

        <!-- Desktop Sidebar -->
        <div class="hidden space-y-1 lg:block">
          <RouterLink
            to="/profile"
            class="block border-l-2 border-black py-2 pl-4 font-medium text-black"
          >
            Tài khoản
          </RouterLink>
          <RouterLink
            to="/orders"
            class="block border-l-2 border-transparent py-2 pl-4 text-light-charcoal hover:border-black hover:text-black"
          >
            Đơn hàng của tôi
          </RouterLink>
        </div>
      </div>

      <!-- Main Content -->
      <div class="col-span-1 space-y-8 lg:col-span-3">
        <!-- Account Info -->
        <div class="rounded-[var(--radius)] bg-white p-6">
          <h2 class="mb-4 font-serif text-xl">Thông tin chung</h2>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p class="mb-1 font-mono text-xs tracking-widest text-light-charcoal uppercase">Email</p>
              <p>{{ auth.user?.email }}</p>
            </div>
            <div>
              <p class="mb-1 font-mono text-xs tracking-widest text-light-charcoal uppercase">Ngày tham gia</p>
              <p>{{ auth.user?.createdAt ? formatDate(auth.user.createdAt) : '-' }}</p>
            </div>
          </div>
        </div>

        <form @submit.prevent="handleSave" class="space-y-8">
          <!-- Personal Information -->
          <div class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="mb-4 font-serif text-xl">Thông tin cá nhân</h2>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="flex flex-col">
                <label class="mb-1 text-sm font-medium">Họ tên</label>
                <input
                  v-model="form.name"
                  type="text"
                  class="field"
                  placeholder="Nhập họ tên"
                  required
                />
              </div>
              <div class="flex flex-col">
                <label class="mb-1 text-sm font-medium">Số điện thoại</label>
                <input
                  v-model="form.phone"
                  type="tel"
                  class="field"
                  placeholder="Nhập số điện thoại"
                />
              </div>
            </div>
          </div>

          <!-- Shipping Address -->
          <div class="rounded-[var(--radius)] bg-white p-6">
            <h2 class="mb-4 font-serif text-xl">Địa chỉ giao hàng mặc định</h2>
            
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="flex flex-col sm:col-span-2">
                <label class="mb-1 text-sm font-medium">Địa chỉ cụ thể (Số nhà, đường)</label>
                <input
                  v-model="form.address.street"
                  type="text"
                  class="field"
                  placeholder="Ví dụ: 123 Đường Lê Lợi"
                />
              </div>
              <div class="flex flex-col">
                <label class="mb-1 text-sm font-medium">Phường / Xã</label>
                <input
                  v-model="form.address.ward"
                  type="text"
                  class="field"
                  placeholder="Nhập Phường/Xã"
                />
              </div>
              <div class="flex flex-col">
                <label class="mb-1 text-sm font-medium">Quận / Huyện</label>
                <input
                  v-model="form.address.district"
                  type="text"
                  class="field"
                  placeholder="Nhập Quận/Huyện"
                />
              </div>
              <div class="flex flex-col sm:col-span-2">
                <label class="mb-1 text-sm font-medium">Tỉnh / Thành phố</label>
                <input
                  v-model="form.address.city"
                  type="text"
                  class="field"
                  placeholder="Nhập Tỉnh/Thành phố"
                />
              </div>
            </div>
          </div>
          
          <div v-if="errorMsg" class="text-sm text-red">
            {{ errorMsg }}
          </div>

          <div class="flex justify-end">
            <button
              type="submit"
              class="btn btn-secondary px-8"
              :disabled="isSaving"
            >
              {{ isSaving ? 'Đang lưu...' : 'Lưu thay đổi' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
