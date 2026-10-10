"use client";

// web/src/components/ui/ToastContainer.tsx
// Port từ client/src/components/ui/ToastContainer.vue
import { useToastStore, type ToastType } from "@/stores/useToastStore";

const typeClasses: Record<ToastType, string> = {
  success: "bg-green text-white",
  error: "bg-sale-red text-white",
  warning: "bg-yellow-500 text-white",
  info: "bg-black text-white",
};

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const remove = useToastStore((s) => s.remove);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-20 right-4 z-[100] max-w-sm space-y-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`${typeClasses[t.type] || typeClasses.info} animate-toast-in flex cursor-pointer items-center gap-2 rounded-lg px-4 py-3 text-sm shadow-lg`}
          onClick={() => remove(t.id)}
        >
          <span className="flex-1">{t.message}</span>
          <button
            type="button"
            className="text-lg leading-none opacity-70 hover:opacity-100"
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
