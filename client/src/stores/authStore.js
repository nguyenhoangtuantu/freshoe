// client/src/stores/authStore.js
// [v3.0 SEC-1] KHÔNG lưu token, chỉ lưu user object
// Token nằm trong httpOnly cookie, JS không đọc được
import { defineStore } from 'pinia'
import api from '@/composables/useApi'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null, // {id, name, email, phone, role, address, createdAt}
    loading: true, // mặc định true → fetchProfile set false khi xong
  }),

  getters: {
    isLoggedIn: (state) => !!state.user,
    isAdmin: (state) => state.user?.role === 'admin',
  },

  actions: {
    async login(email, password) {
      const { data } = await api.post('/auth/login', { email, password })
      this.user = data.user
      return data.user
    },

    async register(name, email, password, phone) {
      const { data } = await api.post('/auth/register', { name, email, password, phone })
      this.user = data.user
      return data.user
    },

    // Gọi khi app load — verify cookie còn valid không
    async fetchProfile() {
      try {
        this.loading = true
        const { data } = await api.get('/auth/me')
        this.user = data
      } catch {
        this.user = null // Cookie hết hạn hoặc không có
      } finally {
        this.loading = false
      }
    },

    async logout() {
      try {
        await api.post('/auth/logout')
      } catch {
        // Server có thể đã clear cookie rồi — bỏ qua lỗi
      }
      this.user = null
    },

    async updateProfile(data) {
      const { data: updated } = await api.put('/auth/profile', data)
      this.user = updated
      return updated
    },
  },
  // [v3.1 FIX E] KHÔNG persist — tránh XSS giả mạo user.role
  // Reload → fetchProfile() trong main.js
})
