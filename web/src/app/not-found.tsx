// web/src/app/not-found.tsx
// Port từ client/src/views/NotFoundView.vue
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4">
      <h1 className="mb-4 font-serif text-6xl">404</h1>
      <p className="mb-6 text-lg text-charcoal">Trang bạn tìm không tồn tại</p>
      <Link href="/" className="btn btn-secondary btn-large">
        Về trang chủ
      </Link>
    </div>
  );
}
