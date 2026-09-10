// client/src/composables/useFormat.js
// Shared display helpers — money, dates, order status.

export function formatPrice(value) {
  return '$' + Number(value || 0).toFixed(2)
}

export function formatDate(value) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateTime(value) {
  if (!value) return ''
  return new Date(value).toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

// Mirrors the backend's ORDER_STATUSES. Chips stay inside the allbirds
// palette: natural-white for neutral states, green / red for terminal ones.
export const ORDER_STATUS = {
  pending: { label: 'Pending', classes: 'bg-natural-white text-black' },
  confirmed: { label: 'Confirmed', classes: 'bg-natural-white text-black' },
  shipping: { label: 'Shipping', classes: 'bg-khaki/10 text-khaki' },
  delivered: { label: 'Delivered', classes: 'bg-green/10 text-green' },
  cancelled: { label: 'Cancelled', classes: 'bg-red/10 text-red' },
}

export function orderStatusLabel(status) {
  return ORDER_STATUS[status]?.label || status
}

export const PAYMENT_METHOD = {
  cod: 'Cash on delivery',
  bank_transfer: 'Bank transfer',
}

export function paymentMethodLabel(method) {
  return PAYMENT_METHOD[method] || method
}

// Flatten shippingAddress (object) into a single line
export function formatAddress(address) {
  if (!address) return ''
  if (typeof address === 'string') return address
  return [address.street, address.ward, address.district, address.city]
    .filter(Boolean)
    .join(', ')
}
