"use client";

// web/src/components/layout/RequireAuth.tsx
// Thay cho router.beforeEach guard trong client/src/router/index.js.
// Bọc quanh page cần đăng nhập (meta.requiresAuth / requiresAdmin).
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import LoadingSpinner from "@/components/ui/LoadingSpinner";

interface RequireAuthProps {
  children: React.ReactNode;
  /** Bắt buộc role admin (tương đương meta.requiresAdmin) */
  requireAdmin?: boolean;
}

export default function RequireAuth({ children, requireAdmin = false }: RequireAuthProps) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);

  useEffect(() => {
    // Đợi fetchProfile() xong mới quyết định — tránh đá guest ra ngoài oan
    if (loading) return;

    if (!user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }
    if (requireAdmin && user.role !== "admin") {
      router.replace("/");
    }
  }, [loading, user, requireAdmin, router, pathname]);

  if (loading || !user || (requireAdmin && user.role !== "admin")) {
    return (
      <div className="page flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return <>{children}</>;
}
