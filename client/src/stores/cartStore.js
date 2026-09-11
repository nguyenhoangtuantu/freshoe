// client/src/stores/cartStore.js
// [FIX 3.1] Guest mode (localStorage) + Auth mode (API)
//
// Guest cart persist { productId, size, quantity, handle, title, image } — ĐỦ để render ngay
// sau khi reload, nhưng CỐ TÌNH không persist price/stock: hai field đó chỉ được điền bởi
// refreshLocalPrices() từ API, nên không bao giờ hiển thị giá cũ mà admin đã đổi.
import { defineStore } from 'pinia'
import api from '@/composables/useApi'
import { useAuthStore } from './authStore'

// Khớp với server/.env — FREE_SHIPPING_THRESHOLD=75, SHIPPING_FEE=5
const FREE_SHIPPING_THRESHOLD = 75
const SHIPPING_FEE = 5

export const useCartStore = defineStore('cart', {
  state: () => ({
    // Guest cart: [{ productId, size, quantity, handle, title, image, price, stock, unavailable }]
    // price/stock = null cho tới khi refreshLocalPrices() chạy xong
    localItems: [],

    // DB cart (khi đã login) — lấy nguyên shape từ GET /api/cart
    dbItems: [],
    dbSubtotal: 0,
    dbItemCount: 0,
    dbShippingFee: 0,

    loading: false,
    refreshing: false,

    appliedCoupon: null, // { code, type, value, discount, minOrderAmount, maxDiscount }
  }),

  getters: {
    isGuest() {
      return !useAuthStore().isLoggedIn
    },

    items(state) {
      return this.isGuest ? state.localItems : state.dbItems
    },

    itemCount(state) {
      if (!this.isGuest) return state.dbItemCount
      return state.localItems.reduce((sum, i) => sum + i.quantity, 0)
    },

    subtotal(state) {
      if (!this.isGuest) return state.dbSubtotal
      const sum = state.localItems.reduce((acc, i) => {
        if (i.unavailable) return acc
        return acc + Number(i.price || 0) * i.quantity
      }, 0)
      return Math.round(sum * 100) / 100
    },

    shippingFee(state) {
      if (!this.isGuest) return state.dbShippingFee
      if (this.subtotal <= 0) return 0
      return this.subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE
    },

    discount(state) {
      return state.appliedCoupon?.discount || 0
    },

    total() {
      return Math.max(0, this.subtotal + this.shippingFee - this.discount)
    },

    // Có món hết hàng / ngừng bán -> chặn checkout
    hasUnavailableItems(state) {
      if (!this.isGuest) return state.dbItems.some((i) => !i.available)
      return state.localItems.some((i) => i.unavailable || (i.stock !== null && i.stock < i.quantity))
    },

    isEmpty() {
      return this.items.length === 0
    },

    // Số lượng đang có trong giỏ của 1 SP + size (cả guest lẫn DB) — trang sản phẩm
    // dùng để tính tồn kho trên TỔNG (trong giỏ + lần thêm), giống server ở /cart/add
    quantityOf() {
      return (productId, size) =>
        this.items.find((i) => i.productId === productId && i.size === size)?.quantity || 0
    },

    // Payload gửi cho POST /api/orders/guest
    guestOrderItems(state) {
      return state.localItems
        .filter((i) => !i.unavailable)
        .map(({ productId, size, quantity }) => ({ productId, size, quantity }))
    },
  },

  actions: {
    // ==================== GUEST MODE ====================

    // product: { title, price, handle, image } — lấy từ trang chi tiết sản phẩm
    addItemLocal(productId, size, quantity = 1, product = null) {
      const existing = this.localItems.find(
        (i) => i.productId === productId && i.size === size
      )
      if (existing) {
        existing.quantity += quantity
        return
      }
      this.localItems.push({
        productId,
        size,
        quantity,
        handle: product?.handle || null,
        title: product?.title || '',
        image: product?.image || '',
        price: product?.price != null ? Number(product.price) : null,
        stock: null,
        unavailable: false,
      })
    },

    updateItemLocal(productId, size, quantity) {
      const idx = this.localItems.findIndex(
        (i) => i.productId === productId && i.size === size
      )
      if (idx === -1) return
      if (quantity <= 0) {
        this.localItems.splice(idx, 1)
      } else {
        this.localItems[idx].quantity = quantity
      }
    },

    removeItemLocal(productId, size) {
      this.localItems = this.localItems.filter(
        (i) => !(i.productId === productId && i.size === size)
      )
    },

    clearLocalCart() {
      this.localItems = []
    },

    // Lấy giá + tồn kho mới nhất cho guest cart.
    // BE chỉ tra sản phẩm theo handle (GET /products/:handle), không có endpoint theo id —
    // nên handle được persist kèm để refetch được sau khi reload.
    async refreshLocalPrices() {
      if (this.localItems.length === 0) return

      this.refreshing = true
      try {
        const handles = [...new Set(this.localItems.map((i) => i.handle).filter(Boolean))]

        const results = await Promise.allSettled(
          handles.map((h) => api.get(`/products/${h}`))
        )

        const byHandle = new Map()
        results.forEach((res, idx) => {
          if (res.status === 'fulfilled') {
            byHandle.set(handles[idx], res.value.data.product)
          }
        })

        for (const item of this.localItems) {
          // Món cũ lưu từ trước khi có handle -> không refetch được
          if (!item.handle) {
            item.unavailable = true
            continue
          }

          const product = byHandle.get(item.handle)
          if (!product) {
            // 404 = sản phẩm đã bị gỡ bán
            item.unavailable = true
            continue
          }

          const variant = product.variants?.find((v) => v.size === item.size)
          item.title = product.title
          item.price = Number(product.price)
          item.image = product.images?.[0]?.url || item.image
          item.stock = variant ? variant.stock : 0
          item.unavailable = !variant
        }
      } finally {
        this.refreshing = false
      }
    },

    // ==================== AUTH MODE (API) ====================

    async fetchCart() {
      if (this.isGuest) return
      try {
        this.loading = true
        const { data } = await api.get('/cart')
        this.dbItems = data.items || []
        this.dbSubtotal = data.subtotal || 0
        this.dbItemCount = data.itemCount || 0
        this.dbShippingFee = data.shippingFee || 0
      } catch {
        this.dbItems = []
      } finally {
        this.loading = false
      }
    },

    async addItem(productId, size, quantity = 1) {
      if (this.isGuest) {
        this.addItemLocal(productId, size, quantity)
        return
      }
      await api.post('/cart/add', { productId, size, quantity })
      await this.fetchCart()
    },

    async updateItem(cartItemId, quantity) {
      if (this.isGuest) return
      await api.put('/cart/update', { cartItemId, quantity })
      await this.fetchCart()
    },

    async removeItem(cartItemId) {
      if (this.isGuest) return
      await api.delete(`/cart/remove/${cartItemId}`)
      await this.fetchCart()
    },

    async clearCart() {
      if (this.isGuest) {
        this.clearLocalCart()
        return
      }
      await api.delete('/cart/clear')
      this.dbItems = []
      this.dbSubtotal = 0
      this.dbItemCount = 0
      this.dbShippingFee = 0
    },

    // ==================== DÙNG CHUNG CHO CẢ 2 MODE ====================
    // CartView không phải tự phân nhánh guest/auth ở mỗi nút bấm

    async setQuantity(item, quantity) {
      if (this.isGuest) {
        this.updateItemLocal(item.productId, item.size, quantity)
      } else {
        await this.updateItem(item.cartItemId, quantity)
      }
      await this.revalidateCoupon()
    },

    async removeLine(item) {
      if (this.isGuest) {
        this.removeItemLocal(item.productId, item.size)
      } else {
        await this.removeItem(item.cartItemId)
      }
      await this.revalidateCoupon()
    },

    // Load giỏ hàng đúng theo mode hiện tại
    async loadCart() {
      if (this.isGuest) {
        await this.refreshLocalPrices()
      } else {
        await this.fetchCart()
      }
    },

    // Merge guest cart → DB khi login thành công
    async mergeGuestCart() {
      if (this.localItems.length === 0) return
      try {
        const items = this.localItems
          .filter((i) => !i.unavailable)
          .map(({ productId, size, quantity }) => ({ productId, size, quantity }))
        if (items.length === 0) return

        await api.post('/cart/merge', { items })
        this.clearLocalCart()
        await this.fetchCart()
      } catch (e) {
        console.warn('Merge guest cart failed:', e.message)
      }
    },

    // ==================== COUPON ====================

    async validateCoupon(code) {
      const { data } = await api.post('/coupons/validate', {
        code,
        cartTotal: this.subtotal,
      })
      if (data.valid) {
        this.appliedCoupon = {
          code: data.coupon.code,
          type: data.coupon.type,
          value: Number(data.coupon.value),
          discount: Number(data.discount),
          minOrderAmount: Number(data.coupon.minOrderAmount),
          maxDiscount: data.coupon.maxDiscount ? Number(data.coupon.maxDiscount) : null,
        }
      }
      return data
    },

    // Giỏ đổi thì mức giảm cũng đổi (vd tụt xuống dưới minOrderAmount) -> tính lại
    async revalidateCoupon() {
      if (!this.appliedCoupon) return
      try {
        const data = await this.validateCoupon(this.appliedCoupon.code)
        if (!data.valid) this.appliedCoupon = null
      } catch {
        this.appliedCoupon = null
      }
    },

    clearCoupon() {
      this.appliedCoupon = null
    },
  },

  persist: {
    pick: ['localItems'],
    serializer: {
      // Chỉ giữ field hiển thị + handle để refetch. KHÔNG persist price/stock:
      // hai field đó phải luôn đến từ API để không hiện giá cũ.
      serialize: (state) =>
        JSON.stringify({
          localItems: (state.localItems || []).map((i) => ({
            productId: i.productId,
            size: i.size,
            quantity: i.quantity,
            handle: i.handle,
            title: i.title,
            image: i.image,
          })),
        }),
      deserialize: (str) => {
        const parsed = JSON.parse(str)
        return {
          localItems: (parsed.localItems || []).map((i) => ({
            ...i,
            price: null,
            stock: null,
            unavailable: false,
          })),
        }
      },
    },
  },
})
