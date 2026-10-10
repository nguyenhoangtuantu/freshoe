// web/src/lib/format.ts
// Port từ client/src/composables/useFormat.js — money, dates, order status.

import type { Address, OrderStatus, PaymentMethod } from "./types";

export function formatPrice(value: number | string | null | undefined): string {
  return "$" + Number(value || 0).toFixed(2);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  return new Date(value).toLocaleString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

interface StatusMeta {
  label: string;
  classes: string;
}

/** Khớp với ORDER_STATUSES của backend. Chip dùng đúng allbirds palette. */
export const ORDER_STATUS: Record<OrderStatus, StatusMeta> = {
  pending: { label: "Pending", classes: "bg-natural-white text-black" },
  confirmed: { label: "Confirmed", classes: "bg-natural-white text-black" },
  shipping: { label: "Shipping", classes: "bg-khaki/10 text-khaki" },
  delivered: { label: "Delivered", classes: "bg-green/10 text-green" },
  cancelled: { label: "Cancelled", classes: "bg-red/10 text-red" },
};

export function orderStatusMeta(status: string): StatusMeta {
  return (
    ORDER_STATUS[status as OrderStatus] || {
      label: status,
      classes: "bg-natural-white text-black",
    }
  );
}

export function orderStatusLabel(status: string): string {
  return orderStatusMeta(status).label;
}

export const PAYMENT_METHOD: Record<PaymentMethod, string> = {
  cod: "Cash on delivery",
  bank_transfer: "Bank transfer",
};

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD[method as PaymentMethod] || method;
}

/** Gộp shippingAddress (object) thành 1 dòng */
export function formatAddress(address: Address | string | null | undefined): string {
  if (!address) return "";
  if (typeof address === "string") return address;
  return [address.street, address.ward, address.district, address.city]
    .filter(Boolean)
    .join(", ");
}
