// server/utils/money.js
// Tinh tien bang Prisma.Decimal (decimal.js) — KHONG dung float de tranh sai so 0.1 + 0.2
const { Prisma } = require('@prisma/client');

const D = (v) => new Prisma.Decimal(v ?? 0);

// Lam tron 2 chu so thap phan, lam tron nua len (giong ke toan)
const round2 = (v) => D(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

// Doi Decimal -> Number cho JSON response (JSON khong hieu Decimal)
const toNum = (v) => (v === null || v === undefined ? null : Number(v));

// Phi ship: mien phi khi >= nguong
function shippingFeeFor(subtotal) {
  const threshold = D(process.env.FREE_SHIPPING_THRESHOLD || 75);
  const fee = D(process.env.SHIPPING_FEE || 5);
  return D(subtotal).gte(threshold) ? D(0) : fee;
}

const REVENUE_STATUSES = ['pending', 'confirmed', 'shipping', 'delivered'];

module.exports = { REVENUE_STATUSES, D, round2, toNum, shippingFeeFor };
