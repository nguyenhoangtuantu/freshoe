// web/src/stores/useToastStore.ts
// Port từ client/src/composables/useToast.js (module-level ref -> Zustand)
import { create } from "zustand";

export type ToastType = "success" | "error" | "warning" | "info";

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastState {
  toasts: Toast[];
  show: (message: string, type?: ToastType, duration?: number) => number;
  remove: (id: number) => void;
  success: (message: string, duration?: number) => number;
  error: (message: string, duration?: number) => number;
  warning: (message: string, duration?: number) => number;
}

let toastId = 0;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  show(message, type = "info", duration = 3000) {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, message, type }] });
    if (duration > 0) {
      setTimeout(() => get().remove(id), duration);
    }
    return id;
  },

  remove(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },

  success: (message, duration) => get().show(message, "success", duration),
  error: (message, duration) => get().show(message, "error", duration),
  warning: (message, duration) => get().show(message, "warning", duration),
}));

/** Helper gọi toast ngoài React component (event handler, store, ...) */
export const toast = {
  show: (m: string, t?: ToastType, d?: number) => useToastStore.getState().show(m, t, d),
  success: (m: string, d?: number) => useToastStore.getState().success(m, d),
  error: (m: string, d?: number) => useToastStore.getState().error(m, d),
  warning: (m: string, d?: number) => useToastStore.getState().warning(m, d),
};
