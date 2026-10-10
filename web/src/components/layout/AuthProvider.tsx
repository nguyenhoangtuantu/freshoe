"use client";

// web/src/components/layout/AuthProvider.tsx
// Thay cho phần `auth.fetchProfile()` trong client/src/main.js:
// verify cookie httpOnly ngay khi app load, KHÔNG persist user.
import { useEffect } from "react";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Nạp giỏ ngay sau khi biết là guest hay user — badge trên header phải đúng
    // ở MỌI trang, không chỉ /cart. loadCart() tự chờ fetchProfile() xong.
    useAuthStore
      .getState()
      .fetchProfile()
      .finally(() => {
        useCartStore.getState().loadCart();
      });
  }, []);

  return <>{children}</>;
}
