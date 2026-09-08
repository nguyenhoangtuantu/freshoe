// server/utils/serializers.js
// Prisma tra ve Decimal (object), JSON.stringify se ra chuoi la -> chuyen sang Number o day.
// Dong thoi tinh san isOnSale / discountPercent cho FE khoi phai tinh lai.
const { toNum } = require('./money');

function saleInfo(price, compareAtPrice) {
  const p = Number(price);
  const c = compareAtPrice === null || compareAtPrice === undefined ? null : Number(compareAtPrice);
  const isOnSale = c !== null && c > p;
  return {
    isOnSale,
    discountPercent: isOnSale ? Math.round((1 - p / c) * 100) : 0,
  };
}

// Dung cho danh sach / card san pham (chi 2 anh dau cho hieu ung hover)
function productCard(p) {
  return {
    id: p.id,
    title: p.title,
    handle: p.handle,
    price: toNum(p.price),
    compareAtPrice: toNum(p.compareAtPrice),
    ...saleInfo(p.price, p.compareAtPrice),
    gender: p.gender,
    material: p.material,
    hue: p.hue,
    color: p.color,
    silhouette: p.silhouette,
    rating: toNum(p.rating),
    reviewCount: p.reviewCount,
    featured: p.featured,
    categoryId: p.categoryId,
    category: p.category ? { id: p.category.id, name: p.category.name, slug: p.category.slug } : null,
    images: (p.images || []).map((img) => ({ id: img.id, url: img.url, position: img.position })),
  };
}

// Dung cho trang chi tiet san pham
function productFull(p) {
  return {
    ...productCard(p),
    description: p.description,
    isActive: p.isActive,
    createdAt: p.createdAt,
    variants: (p.variants || []).map((v) => ({
      id: v.id,
      size: v.size,
      stock: v.stock,
      sku: v.sku,
      inStock: v.stock > 0,
    })),
    totalStock: (p.variants || []).reduce((sum, v) => sum + v.stock, 0),
  };
}

function orderSummary(o) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    subtotal: toNum(o.subtotal),
    shippingFee: toNum(o.shippingFee),
    discount: toNum(o.discount),
    total: toNum(o.total),
    couponCode: o.couponCode,
    paymentMethod: o.paymentMethod,
    createdAt: o.createdAt,
    itemCount: o.items ? o.items.reduce((s, i) => s + i.quantity, 0) : undefined,
  };
}

function orderFull(o) {
  let shippingAddress = o.shippingAddress;
  try {
    shippingAddress = JSON.parse(o.shippingAddress);
  } catch {
    /* du lieu cu dang text thuan -> giu nguyen */
  }

  return {
    ...orderSummary(o),
    note: o.note,
    updatedAt: o.updatedAt,
    shippingAddress,
    user: o.user ? { id: o.user.id, name: o.user.name, email: o.user.email } : undefined,
    items: (o.items || []).map((i) => ({
      id: i.id,
      productId: i.productId,
      productTitle: i.productTitle,
      productImage: i.productImage,
      handle: i.product?.handle ?? null, // null khi SP da bi xoa (onDelete: SetNull)
      size: i.size,
      quantity: i.quantity,
      price: toNum(i.price),
      lineTotal: Number((Number(i.price) * i.quantity).toFixed(2)),
    })),
  };
}

function couponPublic(c) {
  return {
    id: c.id,
    code: c.code,
    type: c.type,
    value: toNum(c.value),
    minOrderAmount: toNum(c.minOrderAmount),
    maxDiscount: toNum(c.maxDiscount),
    usageLimit: c.usageLimit,
    usedCount: c.usedCount,
    usagePerUser: c.usagePerUser,
    startDate: c.startDate,
    endDate: c.endDate,
    isActive: c.isActive,
    createdAt: c.createdAt,
  };
}

module.exports = { saleInfo, productCard, productFull, orderSummary, orderFull, couponPublic };
