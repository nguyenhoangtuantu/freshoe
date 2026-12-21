const ApiError = require('../utils/ApiError');
const { orderFull } = require('../utils/serializers');

const day = 86400000;
const localDate = (date) => new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
const cents = (value) => Math.round(Number(value) * 100);
const { REVENUE_STATUSES } = require('../utils/money');
const invalid = () => ApiError.badRequest('Invalid report filters', 'INVALID_REPORT');

function midnight(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw invalid();
  const date = new Date(value + 'T00:00:00+07:00');
  if (!Number.isFinite(date.getTime()) || localDate(date) !== value) throw invalid();
  return date;
}

function orderFilters({ from, to, status }, revenue) {
  const where = {};
  if (from || to) {
    const gte = from ? midnight(from) : undefined;
    const lt = to ? new Date(midnight(to).getTime() + day) : undefined;
    if (gte && lt && gte >= lt) throw invalid();
    where.createdAt = { gte, lt };
  }
  if (revenue) where.status = { in: REVENUE_STATUSES };
  else if (status && status !== 'all') {
    if (![...REVENUE_STATUSES, 'cancelled'].includes(status)) throw invalid();
    where.status = status;
  }
  return where;
}

async function reportData(db, kind, params) {
  const { q = '', from, to, status, group = 'month' } = params;
  if (Object.values(params).some(v => typeof v !== 'string') || q.length > 200) throw invalid();
  if (kind === 'categories') {
    const categories = await db.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: { where: { isActive: true } } } } },
    });
    return { title: 'Categories', headers: ['ID', 'Category', 'Slug', 'Active products'],
      widths: [12, 34, 38, 21], rows: categories.map(c => [c.id, c.name, c.slug, c._count.products]) };
  }
  if (kind === 'products' || kind === 'inventory') {
    const products = await db.product.findMany({
      where: q ? { title: { contains: q, mode: 'insensitive' } } : {},
      orderBy: { id: 'desc' },
      include: { category: { select: { name: true } }, variants: { orderBy: { id: 'asc' } } },
    });
    const info = q ? 'Title contains “' + q + '”' : 'All products';
    const state = p => p.isActive ? 'Active' : 'Paused';
    if (kind === 'inventory') return {
      title: 'Inventory by size', info, headers: ['ID', 'Product', 'SKU', 'Size', 'Stock', 'Status'],
      widths: [10, 60, 30, 12, 12, 14], stock: 4,
      rows: products.flatMap(p => p.variants.map(v => [p.id, p.title, v.sku, v.size, v.stock, state(p)])),
    };
    return { title: 'Products', info,
      headers: ['ID', 'Product', 'Category', 'Gender', 'Original', 'Discount', 'Selling price', 'Stock', 'Status'],
      widths: [10, 60, 22, 14, 16, 14, 17, 12, 14], money: [4, 6], percent: 5, stock: 7,
      rows: products.map(p => {
        const price = Number(p.price);
        const original = Math.max(price, Number(p.compareAtPrice));
        return [p.id, p.title, p.category?.name, p.gender, original, original ? 1 - price / original : 0,
          price, p.variants.reduce((n, v) => n + v.stock, 0), state(p)];
      }),
    };
  }
  if (!['orders', 'revenue'].includes(kind)) throw invalid();
  const period = from || to ? (from || 'Start') + ' – ' + (to || 'Present') : 'All dates';
  const where = orderFilters(params, kind === 'revenue');
  if (kind === 'orders') {
    const orders = await db.order.findMany({ where, orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true } } } });
    return { title: 'Orders', info: period + '  /  ' + (status || 'all'),
      headers: ['Order', 'Date', 'Customer', 'Status', 'Payment', 'Subtotal', 'Shipping', 'Discount', 'Total'],
      widths: [30, 16, 34, 17, 15, 16, 16, 16, 16], money: [5, 6, 7, 8],
      rows: orders.map(o => [o.orderNumber, localDate(o.createdAt), o.user.name, o.status, o.paymentMethod,
        Number(o.subtotal), Number(o.shippingFee), Number(o.discount), Number(o.total)]),
    };
  }
  if (!['day', 'month', 'year'].includes(group)) throw invalid();
  const orders = await db.order.findMany({ where, orderBy: { createdAt: 'asc' },
    select: { createdAt: true, subtotal: true, shippingFee: true, discount: true, total: true } });
  const groups = new Map();
  for (const o of orders) {
    const key = localDate(o.createdAt).slice(0, { day: 10, month: 7, year: 4 }[group]);
    const row = groups.get(key) || [0, 0, 0, 0, 0];
    row[0]++;
    row[1] += cents(o.subtotal);
    row[2] += cents(o.shippingFee);
    row[3] += cents(o.discount);
    row[4] += cents(o.total);
    groups.set(key, row);
  }
  return { title: 'Revenue by ' + group, info: period + '  /  Excludes cancelled orders',
    headers: ['Period', 'Orders', 'Subtotal', 'Shipping', 'Discount', 'Revenue'],
    widths: [20, 14, 19, 18, 18, 20], money: [2, 3, 4, 5], totals: true,
    rows: Array.from(groups, ([key, [count, ...values]]) => [key, count, ...values.map(n => n / 100)]),
  };
}

async function invoiceData(db, id) {
  const record = await db.order.findUnique({ where: { id }, include: { items: { orderBy: { id: 'asc' } } } });
  if (!record) throw ApiError.notFound('Order not found', 'ORDER_NOT_FOUND');
  const o = orderFull(record);
  const a = o.shippingAddress || {};
  const address = typeof a === 'string' ? a : [a.name, a.phone, a.street, a.ward, a.district, a.city].filter(Boolean).join(', ');
  return { title: 'Invoice   ' + o.orderNumber,
    info: [localDate(o.createdAt), o.status.toUpperCase(), o.paymentMethod, o.couponCode].filter(Boolean).join('   /   '),
    address, headers: ['Item', 'Size', 'Qty', 'Unit price', 'Amount'], widths: [48, 10, 8, 16, 16], money: [3, 4],
    rows: o.items.map(i => [i.productTitle, i.size, i.quantity, i.price, i.lineTotal]),
    summary: [['Subtotal', o.subtotal], ['Discount', -o.discount], ['Shipping', o.shippingFee], ['Total', o.total]],
  };
}

module.exports = { reportData, invoiceData, localDate };
