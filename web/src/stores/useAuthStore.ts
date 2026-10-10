// web/src/stores/useAuthStore.ts
// Port từ client/src/stores/authStore.js (Pinia -> Zustand)
// [SEC-1] KHÔNG lưu token, chỉ lưu user object.
// Token nằm trong httpOnly cookie, JS không đọc được.
// KHÔNG persist — tránh XSS giả mạo user.role. Reload -> fetchProfile().
import { create } from "zustand";
import api from "@/lib/api";
import type { Address, User } from "@/lib/types";

interface AuthState {
  user: User | null;
  /** mặc định true -> fetchProfile() set false khi xong */
  loading: boolean;

  isLoggedIn: () => boolean;
  isAdmin: () => boolean;
  /** resolve khi fetchProfile() lần đầu xong — cart store chờ trước khi quyết định guest/user */
  waitUntilResolved: () => Promise<void>;

  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    otp?: string;
  }) => Promise<User>;
  fetchProfile: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: {
    name?: string;
    phone?: string;
    address?: Address;
  }) => Promise<User>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  loading: true,

  isLoggedIn: () => !!get().user,
  isAdmin: () => get().user?.role === "admin",

  /**
   * Chờ lần fetchProfile() đầu tiên xong.
   *
   * Store giỏ hàng phải biết CHẮC CHẮN là guest hay user đã đăng nhập trước khi
   * quyết định đọc localStorage hay gọi /api/cart. Nếu không chờ, loadCart()
   * chạy lúc loading vẫn true sẽ thấy user === null, kết luận nhầm là guest và
   * hiển thị giỏ rỗng dù server đang có hàng.
   */
  async waitUntilResolved() {
    if (!get().loading) return;
    await new Promise<void>((resolve) => {
      const unsub = useAuthStore.subscribe((state) => {
        if (!state.loading) {
          unsub();
          resolve();
        }
      });
      // subscribe() không bắn ngay — kiểm tra lại phòng khi loading đã kịp tắt
      if (!get().loading) {
        unsub();
        resolve();
      }
    });
  },

  async login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    set({ user: data.user });
    return data.user as User;
  },

  async register({ name, email, password, phone, otp }) {
    const { data } = await api.post("/auth/register", {
      name,
      email,
      password,
      phone,
      otp,
    });
    set({ user: data.user });
    return data.user as User;
  },

  // Gọi khi app load — verify cookie còn valid không
  async fetchProfile() {
    try {
      set({ loading: true });
      const { data } = await api.get("/auth/me");
      set({ user: data });
    } catch {
      set({ user: null }); // Cookie hết hạn hoặc không có
    } finally {
      set({ loading: false });
    }
  },

  async logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      // Server có thể đã clear cookie rồi — bỏ qua lỗi
    }
    set({ user: null });
  },

  async updateProfile(payload) {
    const { data } = await api.put("/auth/profile", payload);
    set({ user: data });
    return data as User;
  },
}));
