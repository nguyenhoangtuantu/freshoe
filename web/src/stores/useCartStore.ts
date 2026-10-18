// web/src/stores/useCartStore.ts
// Port từ client/src/stores/cartStore.js (Pinia -> Zustand)
//
// Guest mode (localStorage) + Auth mode (API).
// Guest cart persist { productId, size, quantity, handle, title, image } — ĐỦ để render
// ngay sau khi reload, nhưng CỐ TÌNH không persist price/stock: hai field đó chỉ được
// điền bởi refreshLocalPrices() từ API, nên không bao giờ hiển thị giá cũ admin đã đổi.
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import api from "@/lib/api";
import { useAuthStore } from "./useAuthStore";
import type {
  AppliedCoupon,
  CartItem,
  DbCartItem,
  LocalCartItem,
  Product,
} from "@/lib/types";
import { isDbCartItem } from "@/lib/types";

// Khớp với server/.env — FREE_SHIPPING_THRESHOLD=75, SHIPPING_FEE=5
const FREE_SHIPPING_THRESHOLD = 75;
const SHIPPING_FEE = 5;

interface CartState {
  localItems: LocalCartItem[];
  dbItems: DbCartItem[];
  dbSubtotal: number;
  dbItemCount: number;
  dbShippingFee: number;

  loading: boolean;
  refreshing: boolean;
  appliedCoupon: AppliedCoupon | null;

  // ===== Getters (hàm vì phụ thuộc authStore) =====
  isGuest: () => boolean;
  items: () => CartItem[];
  itemCount: () => number;
  subtotal: () => number;
  shippingFee: () => number;
  discount: () => number;
  total: () => number;
  hasUnavailableItems: () => boolean;
  isEmpty: () => boolean;
  quantityOf: (productId: number | undefined, size: string) => number;
  guestOrderItems: () => Array<{ productId: number; size: string; quantity: number }>;

  // ===== Guest mode =====
  addItemLocal: (
    productId: number,
    size: string,
    quantity?: number,
    product?: { title?: string; price?: number | string; handle?: string; image?: string } | null,
  ) => void;
  updateItemLocal: (productId: number, size: string, quantity: number) => void;
  removeItemLocal: (productId: number, size: string) => void;
  clearLocalCart: () => void;
  refreshLocalPrices: () => Promise<void>;

  // ===== Auth mode =====
  fetchCart: () => Promise<void>;
  addItem: (productId: number, size: string, quantity?: number) => Promise<void>;
  updateItem: (cartItemId: number, quantity: number) => Promise<void>;
  removeItem: (cartItemId: number) => Promise<void>;
  clearCart: () => Promise<void>;

  // ===== Dùng chung =====
  setQuantity: (item: { productId: number; size: string; cartItemId?: number }, quantity: number) => Promise<void>;
  removeLine: (item: { productId: number; size: string; cartItemId?: number }) => Promise<void>;
  loadCart: () => Promise<void>;
  mergeGuestCart: () => Promise<void>;

  // ===== Coupon =====
  validateCoupon: (code: string) => Promise<any>;
  revalidateCoupon: () => Promise<void>;
  clearCoupon: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      localItems: [],
      dbItems: [],
      dbSubtotal: 0,
      dbItemCount: 0,
      dbShippingFee: 0,
      loading: false,
      refreshing: false,
      appliedCoupon: null,

      // ==================== GETTERS ====================

      isGuest: () => !useAuthStore.getState().user,

      items: () => (get().isGuest() ? get().localItems : get().dbItems),

      itemCount: () => {
        if (!get().isGuest()) return get().dbItemCount;
        return get().localItems.reduce((sum, i) => sum + i.quantity, 0);
      },

      subtotal: () => {
        if (!get().isGuest()) return get().dbSubtotal;
        const sum = get().localItems.reduce((acc, i) => {
          if (i.unavailable) return acc;
          return acc + Number(i.price || 0) * i.quantity;
        }, 0);
        return Math.round(sum * 100) / 100;
      },

      shippingFee: () => {
        if (!get().isGuest()) return get().dbShippingFee;
        const sub = get().subtotal();
        if (sub <= 0) return 0;
        return sub >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
      },

      discount: () => get().appliedCoupon?.discount || 0,

      total: () =>
        Math.max(0, get().subtotal() + get().shippingFee() - get().discount()),

      // Có món hết hàng / ngừng bán / vượt hạn mức (khách vãng lai tối đa 5 đôi/mẫu, 10 đôi/đơn) -> chặn checkout
      hasUnavailableItems: () => {
        if (!get().isGuest()) return get().dbItems.some((i) => !i.available);
        const totalQty = get().localItems.reduce((sum, i) => sum + i.quantity, 0);
        return (
          totalQty > 10 ||
          get().localItems.some(
            (i) => i.unavailable || (i.stock !== null && i.stock < i.quantity) || i.quantity > 5,
          )
        );
      },

      isEmpty: () => get().items().length === 0,

      // Số lượng đang có trong giỏ của 1 SP + size — trang sản phẩm dùng để
      // tính tồn kho trên TỔNG (trong giỏ + lần thêm), giống server ở /cart/add
      quantityOf: (productId, size) =>
        get().items().find((i) => i.productId === productId && i.size === size)
          ?.quantity || 0,

      guestOrderItems: () =>
        get()
          .localItems.filter((i) => !i.unavailable)
          .map(({ productId, size, quantity }) => ({ productId, size, quantity })),

      // ==================== GUEST MODE ====================

      addItemLocal: (productId, size, quantity = 1, product = null) => {
        const existing = get().localItems.find(
          (i) => i.productId === productId && i.size === size,
        );
        if (existing) {
          set({
            localItems: get().localItems.map((i) =>
              i.productId === productId && i.size === size
                ? { ...i, quantity: i.quantity + quantity }
                : i,
            ),
          });
          return;
        }
        set({
          localItems: [
            ...get().localItems,
            {
              productId,
              size,
              quantity,
              handle: product?.handle || null,
              title: product?.title || "",
              image: product?.image || "",
              price: product?.price != null ? Number(product.price) : null,
              stock: null,
              unavailable: false,
            },
          ],
        });
      },

      updateItemLocal: (productId, size, quantity) => {
        if (quantity <= 0) {
          get().removeItemLocal(productId, size);
          return;
        }
        set({
          localItems: get().localItems.map((i) =>
            i.productId === productId && i.size === size ? { ...i, quantity } : i,
          ),
        });
      },

      removeItemLocal: (productId, size) => {
        set({
          localItems: get().localItems.filter(
            (i) => !(i.productId === productId && i.size === size),
          ),
        });
      },

      clearLocalCart: () => set({ localItems: [] }),

      // Lấy giá + tồn kho mới nhất cho guest cart.
      // BE chỉ tra sản phẩm theo handle (GET /products/:handle), không có endpoint
      // theo id — nên handle được persist kèm để refetch được sau khi reload.
      async refreshLocalPrices() {
        if (get().localItems.length === 0) return;

        set({ refreshing: true });
        try {
          const handles = [
            ...new Set(get().localItems.map((i) => i.handle).filter(Boolean)),
          ] as string[];

          const results = await Promise.allSettled(
            handles.map((h) => api.get(`/products/${h}`)),
          );

          const byHandle = new Map<string, Product>();
          results.forEach((res, idx) => {
            if (res.status === "fulfilled") {
              byHandle.set(handles[idx], res.value.data.product);
            }
          });

          set({
            localItems: get().localItems.map((item) => {
              // Món cũ lưu từ trước khi có handle -> không refetch được
              if (!item.handle) return { ...item, unavailable: true };

              const product = byHandle.get(item.handle);
              // 404 = sản phẩm đã bị gỡ bán
              if (!product) return { ...item, unavailable: true };

              const variant = product.variants?.find((v) => v.size === item.size);
              return {
                ...item,
                title: product.title,
                price: Number(product.price),
                image: product.images?.[0]?.url || item.image,
                stock: variant ? variant.stock : 0,
                unavailable: !variant,
              };
            }),
          });
        } finally {
          set({ refreshing: false });
        }
      },

      // ==================== AUTH MODE (API) ====================

      async fetchCart() {
        if (get().isGuest()) return;
        try {
          set({ loading: true });
          const { data } = await api.get("/cart");
          set({
            dbItems: data.items || [],
            dbSubtotal: data.subtotal || 0,
            dbItemCount: data.itemCount || 0,
            dbShippingFee: data.shippingFee || 0,
          });
        } catch {
          set({ dbItems: [] });
        } finally {
          set({ loading: false });
        }
      },

      async addItem(productId, size, quantity = 1) {
        if (get().isGuest()) {
          get().addItemLocal(productId, size, quantity);
          return;
        }
        await api.post("/cart/add", { productId, size, quantity });
        await get().fetchCart();
      },

      async updateItem(cartItemId, quantity) {
        if (get().isGuest()) return;
        await api.put("/cart/update", { cartItemId, quantity });
        await get().fetchCart();
      },

      async removeItem(cartItemId) {
        if (get().isGuest()) return;
        await api.delete(`/cart/remove/${cartItemId}`);
        await get().fetchCart();
      },

      async clearCart() {
        if (get().isGuest()) {
          get().clearLocalCart();
          return;
        }
        await api.delete("/cart/clear");
        set({ dbItems: [], dbSubtotal: 0, dbItemCount: 0, dbShippingFee: 0 });
      },

      // ============ DÙNG CHUNG CHO CẢ 2 MODE ============
      // CartView không phải tự phân nhánh guest/auth ở mỗi nút bấm

      async setQuantity(item, quantity) {
        if (get().isGuest()) {
          get().updateItemLocal(item.productId, item.size, quantity);
        } else if (item.cartItemId != null) {
          await get().updateItem(item.cartItemId, quantity);
        }
        await get().revalidateCoupon();
      },

      async removeLine(item) {
        if (get().isGuest()) {
          get().removeItemLocal(item.productId, item.size);
        } else if (item.cartItemId != null) {
          await get().removeItem(item.cartItemId);
        }
        await get().revalidateCoupon();
      },

      // Load giỏ hàng đúng theo mode hiện tại
      async loadCart() {
        // Chờ auth resolve xong mới biết đọc localStorage hay gọi /api/cart.
        // Không chờ -> vừa reload trang là giỏ của user đã đăng nhập hiện rỗng.
        await useAuthStore.getState().waitUntilResolved();

        if (get().isGuest()) {
          await get().refreshLocalPrices();
        } else {
          await get().fetchCart();
        }
      },

      // Merge guest cart -> DB khi login thành công
      async mergeGuestCart() {
        if (get().localItems.length === 0) return;
        try {
          const items = get()
            .localItems.filter((i) => !i.unavailable)
            .map(({ productId, size, quantity }) => ({ productId, size, quantity }));
          if (items.length === 0) return;

          await api.post("/cart/merge", { items });
          get().clearLocalCart();
          await get().fetchCart();
        } catch (e) {
          console.warn("Merge guest cart failed:", e);
        }
      },

      // ==================== COUPON ====================

      async validateCoupon(code) {
        const { data } = await api.post("/coupons/validate", {
          code,
          cartTotal: get().subtotal(),
        });
        if (data.valid) {
          set({
            appliedCoupon: {
              code: data.coupon.code,
              type: data.coupon.type,
              value: Number(data.coupon.value),
              discount: Number(data.discount),
              minOrderAmount: Number(data.coupon.minOrderAmount),
              maxDiscount: data.coupon.maxDiscount
                ? Number(data.coupon.maxDiscount)
                : null,
            },
          });
        }
        return data;
      },

      // Giỏ đổi thì mức giảm cũng đổi (vd tụt xuống dưới minOrderAmount) -> tính lại
      async revalidateCoupon() {
        const coupon = get().appliedCoupon;
        if (!coupon) return;
        try {
          const data = await get().validateCoupon(coupon.code);
          if (!data.valid) set({ appliedCoupon: null });
        } catch {
          set({ appliedCoupon: null });
        }
      },

      clearCoupon: () => set({ appliedCoupon: null }),
    }),
    {
      name: "cart",
      storage: createJSONStorage(() => localStorage),
      // Chỉ giữ field hiển thị + handle. KHÔNG persist price/stock:
      // hai field đó phải luôn đến từ API để không hiện giá cũ.
      partialize: (state) => ({
        localItems: state.localItems.map((i) => ({
          productId: i.productId,
          size: i.size,
          quantity: i.quantity,
          handle: i.handle,
          title: i.title,
          image: i.image,
          price: null,
          stock: null,
          unavailable: false,
        })),
      }),
    },
  ),
);

export { isDbCartItem };
