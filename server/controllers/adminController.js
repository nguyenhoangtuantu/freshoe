// server/controllers/adminController.js
// Tat ca route o day da qua middleware auth + admin.
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { toNum } = require('../utils/money');
const { uniqueSlug } = require('../utils/slug');
const { productFull, orderSummary, orderFull, couponPublic } = require('../utils/serializers');
const { restoreStock } = require('./orderController');

// Don da huy khong tinh vao doanh thu
const REVENUE_STATUSES = ['pending', 'confirmed', 'shipping', 'delivered'];
const ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'];

const ADMIN_PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  variants: { orderBy: { id: 'asc' } },
  images: { orderBy: { position: 'asc' } },
};

// ==================== DASHBOARD ====================
// GET /api/admin/dashboard
exports.dashboard = asyncHandler(async (req, res) => {
  const [revenueAgg, totalOrders, totalProducts, totalUsers, recentOrders, statusGroups, lowStock] =
    await Promise.all([
      prisma.order.aggregate({
        where: { status: { in: REVENUE_STATUSES } },
        _sum: { total: true },
      }),
      prisma.order.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.user.count({ where: { role: 'user' } }),
      prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          user: { select: { id: true, name: true, email: true } },
          items: { select: { quantity: true } },
        },
      }),
      prisma.order.groupBy({ by: ['status'], _count: true }),
      prisma.productVariant.count({ where: { stock: { lte: 5 } } }),
    ]);

  const ordersByStatus = {};
  for (const s of ORDER_STATUSES) ordersByStatus[s] = 0;
  for (const g of statusGroups) ordersByStatus[g.status] = g._count;

  res.json({
    totalRevenue: toNum(revenueAgg._sum.total) || 0,
    totalOrders,
    totalProducts,
    totalUsers,
    lowStockVariants: lowStock,
    ordersByStatus,
    recentOrders: recentOrders.map((o) => ({
      ...orderSummary(o),
      user: { id: o.user.id, name: o.user.name, email: o.user.email },
    })),
  });
});

// ==================== PRODUCTS ====================
// GET /api/admin/products — thay CA san pham da soft-delete
exports.listProducts = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const where = {};
  if (req.query.isActive === 'true') where.isActive = true;
  if (req.query.isActive === 'false') where.isActive = false;
  if (req.query.q) where.title = { contains: String(req.query.q).trim(), mode: 'insensitive' };
  if (req.query.category) where.category = { slug: String(req.query.category) };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: ADMIN_PRODUCT_INCLUDE,
    }),
  ]);

  res.json({
    products: products.map(productFull),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  });
});

// GET /api/admin/products/:id
exports.getProduct = asyncHandler(async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { id: Number(req.params.id) },
    include: ADMIN_PRODUCT_INCLUDE,
  });
  if (!product) throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');
  res.json({ product: productFull(product) });
});

// POST /api/admin/products
// Body: { title, price, compareAtPrice?, description?, categoryId?, gender, material?, color?,
//         hue?, silhouette?, featured?, variants: [{size, stock, sku?}], imageUrls: [string] }
exports.createProduct = asyncHandler(async (req, res) => {
  const b = req.body;

  const handle = await uniqueSlug(b.handle || b.title, async (candidate) => {
    const found = await prisma.product.findUnique({ where: { handle: candidate }, select: { id: true } });
    return !!found;
  });

  const variants = Array.isArray(b.variants) ? b.variants : [];
  const imageUrls = Array.isArray(b.imageUrls) ? b.imageUrls.filter(Boolean) : [];

  const product = await prisma.product.create({
    data: {
      title: String(b.title).trim(),
      handle,
      description: b.description ? String(b.description).trim() : null,
      price: b.price,
      compareAtPrice: b.compareAtPrice === undefined || b.compareAtPrice === null ? null : b.compareAtPrice,
      categoryId: b.categoryId ? Number(b.categoryId) : null,
      gender: b.gender || 'unisex',
      material: b.material || null,
      color: b.color || null,
      hue: b.hue || null,
      silhouette: b.silhouette || null,
      featured: b.featured === true,
      isActive: b.isActive === undefined ? true : b.isActive === true,
      variants: {
        create: variants.map((v) => ({
          size: String(v.size),
          stock: Number(v.stock) || 0,
          sku: v.sku ? String(v.sku) : null,
        })),
      },
      images: {
        create: imageUrls.map((url, i) => ({ url: String(url), position: i + 1 })),
      },
    },
    include: ADMIN_PRODUCT_INCLUDE,
  });

  res.status(201).json({ product: productFull(product) });
});

// PUT /api/admin/products/:id
// Chi cap nhat truong nao duoc gui len. Gui variants/imageUrls thi THAY TOAN BO danh sach do.
exports.updateProduct = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const existing = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');

  const data = {};
  const simpleFields = ['title', 'description', 'gender', 'material', 'color', 'hue', 'silhouette'];
  for (const f of simpleFields) {
    if (b[f] !== undefined) data[f] = b[f] === null || b[f] === '' ? null : String(b[f]).trim();
  }
  if (data.title === null) throw ApiError.badRequest('Ten san pham khong duoc rong', 'INVALID_TITLE');
  if (b.gender !== undefined && !b.gender) data.gender = 'unisex'; // gender NOT NULL trong schema

  if (b.price !== undefined) data.price = b.price;
  if (b.compareAtPrice !== undefined) {
    data.compareAtPrice = b.compareAtPrice === null || b.compareAtPrice === '' ? null : b.compareAtPrice;
  }
  if (b.categoryId !== undefined) data.categoryId = b.categoryId ? Number(b.categoryId) : null;
  if (b.featured !== undefined) data.featured = b.featured === true;
  if (b.isActive !== undefined) data.isActive = b.isActive === true;

  if (b.handle !== undefined && b.handle) {
    const taken = await prisma.product.findFirst({
      where: { handle: String(b.handle), NOT: { id } },
      select: { id: true },
    });
    if (taken) throw ApiError.conflict('Handle nay da duoc dung boi san pham khac', 'HANDLE_TAKEN');
    data.handle = String(b.handle);
  }

  const product = await prisma.$transaction(async (tx) => {
    if (Array.isArray(b.variants)) {
      // Xoa variant khong con trong danh sach moi, upsert phan con lai
      // -> giu nguyen variant.id cu de CartItem/OrderItem khong bi anh huong
      const keepSizes = b.variants.map((v) => String(v.size));
      await tx.productVariant.deleteMany({ where: { productId: id, size: { notIn: keepSizes } } });

      for (const v of b.variants) {
        await tx.productVariant.upsert({
          where: { productId_size: { productId: id, size: String(v.size) } },
          update: { stock: Number(v.stock) || 0, sku: v.sku ? String(v.sku) : null },
          create: {
            productId: id,
            size: String(v.size),
            stock: Number(v.stock) || 0,
            sku: v.sku ? String(v.sku) : null,
          },
        });
      }
    }

    if (Array.isArray(b.imageUrls)) {
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productImage.createMany({
        data: b.imageUrls.filter(Boolean).map((url, i) => ({ productId: id, url: String(url), position: i + 1 })),
      });
    }

    return tx.product.update({ where: { id }, data, include: ADMIN_PRODUCT_INCLUDE });
  });

  res.json({ product: productFull(product) });
});

// DELETE /api/admin/products/:id — [FIX 3.3] SOFT DELETE
exports.deleteProduct = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.product.findUnique({ where: { id }, select: { id: true, isActive: true } });
  if (!existing) throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');

  // KHONG xoa cung: OrderItem cu van tro toi SP nay, va co the bat ban lai bat cu luc nao
  const product = await prisma.product.update({
    where: { id },
    data: { isActive: false },
    include: ADMIN_PRODUCT_INCLUDE,
  });

  // Don SP nay khoi gio hang cua moi nguoi de khong ai checkout duoc hang da ngung ban
  await prisma.cartItem.deleteMany({ where: { productId: id } });

  res.json({ message: 'Da ngung ban san pham', product: productFull(product) });
});

// PUT /api/admin/products/:id/stock — Body: { variants: [{size, stock}] }
exports.updateStock = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const variants = Array.isArray(req.body.variants) ? req.body.variants : [];

  const existing = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');

  await prisma.$transaction(
    variants.map((v) =>
      prisma.productVariant.upsert({
        where: { productId_size: { productId: id, size: String(v.size) } },
        update: { stock: Number(v.stock) || 0 },
        create: { productId: id, size: String(v.size), stock: Number(v.stock) || 0 },
      })
    )
  );

  const product = await prisma.product.findUnique({ where: { id }, include: ADMIN_PRODUCT_INCLUDE });
  res.json({ product: productFull(product) });
});

// ==================== ORDERS ====================
// GET /api/admin/orders?status=pending&q=ORD-...
exports.listOrders = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const where = {};
  if (req.query.status) where.status = String(req.query.status);
  if (req.query.q) {
    const term = String(req.query.q).trim();
    where.OR = [
      { orderNumber: { contains: term, mode: 'insensitive' } },
      { user: { email: { contains: term, mode: 'insensitive' } } },
      { user: { name: { contains: term, mode: 'insensitive' } } },
    ];
  }

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, name: true, email: true } },
        items: { orderBy: { id: 'asc' }, include: { product: { select: { handle: true } } } },
      },
    }),
  ]);

  res.json({
    orders: orders.map(orderFull),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  });
});

// GET /api/admin/orders/:id
exports.getOrder = asyncHandler(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: Number(req.params.id) },
    include: {
      user: { select: { id: true, name: true, email: true } },
      items: { orderBy: { id: 'asc' }, include: { product: { select: { handle: true } } } },
    },
  });
  if (!order) throw ApiError.notFound('Khong tim thay don hang', 'ORDER_NOT_FOUND');
  res.json({ order: orderFull(order) });
});

// PUT /api/admin/orders/:id/status — Body: { status }
// Luong hop le: pending -> confirmed -> shipping -> delivered
//               pending/confirmed -> cancelled (hoan lai ton kho)
const ALLOWED_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['delivered'],
  delivered: [],
  cancelled: [],
};

exports.updateOrderStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status);

  const order = await prisma.$transaction(
    async (tx) => {
      const current = await tx.order.findUnique({ where: { id } });
      if (!current) throw ApiError.notFound('Khong tim thay don hang', 'ORDER_NOT_FOUND');

      if (current.status === status) return null; // khong doi gi

      const allowed = ALLOWED_TRANSITIONS[current.status] || [];
      if (!allowed.includes(status)) {
        throw ApiError.badRequest(
          'Khong the chuyen tu "' + current.status + '" sang "' + status + '"',
          'INVALID_TRANSITION'
        );
      }

      // Admin huy don -> phai hoan ton kho, giong het khi user tu huy
      if (status === 'cancelled') await restoreStock(tx, id);

      return tx.order.update({
        where: { id },
        data: { status },
        include: {
          user: { select: { id: true, name: true, email: true } },
          items: { orderBy: { id: 'asc' }, include: { product: { select: { handle: true } } } },
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 }
  );

  if (!order) {
    const unchanged = await prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true } },
        items: { orderBy: { id: 'asc' }, include: { product: { select: { handle: true } } } },
      },
    });
    return res.json({ order: orderFull(unchanged), message: 'Trang thai khong thay doi' });
  }

  res.json({ order: orderFull(order) });
});

// ==================== USERS ====================
// GET /api/admin/users
exports.listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const where = {};
  if (req.query.q) {
    const term = String(req.query.q).trim();
    where.OR = [
      { name: { contains: term, mode: 'insensitive' } },
      { email: { contains: term, mode: 'insensitive' } },
    ];
  }
  if (req.query.role) where.role = String(req.query.role);
  // [GUEST CHECKOUT] loc rieng khach vang lai (isGuest=true) hoac tai khoan that (isGuest=false)
  if (req.query.isGuest === 'true') where.isGuest = true;
  if (req.query.isGuest === 'false') where.isGuest = false;

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isGuest: true, // [GUEST CHECKOUT] de admin phan biet khach vang lai vs tai khoan that
        createdAt: true,
        _count: { select: { orders: true } },
        // KHONG bao gio select password
      },
    }),
  ]);

  res.json({
    users: users.map((u) => ({ ...u, orderCount: u._count.orders, _count: undefined })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  });
});

// ==================== COUPONS ====================
// GET /api/admin/coupons
exports.listCoupons = asyncHandler(async (req, res) => {
  const coupons = await prisma.coupon.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { usages: true } } },
  });

  res.json({
    coupons: coupons.map((c) => ({ ...couponPublic(c), usersUsed: c._count.usages })),
  });
});

// POST /api/admin/coupons
exports.createCoupon = asyncHandler(async (req, res) => {
  const b = req.body;
  const code = String(b.code).trim().toUpperCase();

  const existing = await prisma.coupon.findUnique({ where: { code }, select: { id: true } });
  if (existing) throw ApiError.conflict('Ma giam gia nay da ton tai', 'CODE_TAKEN');

  const coupon = await prisma.coupon.create({
    data: {
      code,
      type: b.type,
      value: b.value,
      minOrderAmount: b.minOrderAmount === undefined ? 0 : b.minOrderAmount,
      maxDiscount: b.maxDiscount === undefined || b.maxDiscount === null || b.maxDiscount === '' ? null : b.maxDiscount,
      usageLimit: b.usageLimit === undefined ? 100 : Number(b.usageLimit),
      usagePerUser: b.usagePerUser === undefined ? 1 : Number(b.usagePerUser),
      startDate: new Date(b.startDate),
      endDate: new Date(b.endDate),
      isActive: b.isActive === undefined ? true : b.isActive === true,
    },
  });

  res.status(201).json({ coupon: couponPublic(coupon) });
});

// PUT /api/admin/coupons/:id
exports.updateCoupon = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Khong tim thay ma giam gia', 'COUPON_NOT_FOUND');

  const data = {};
  if (b.code !== undefined) {
    const code = String(b.code).trim().toUpperCase();
    const taken = await prisma.coupon.findFirst({ where: { code, NOT: { id } }, select: { id: true } });
    if (taken) throw ApiError.conflict('Ma giam gia nay da ton tai', 'CODE_TAKEN');
    data.code = code;
  }
  if (b.type !== undefined) data.type = b.type;
  if (b.value !== undefined) data.value = b.value;
  if (b.minOrderAmount !== undefined) data.minOrderAmount = b.minOrderAmount;
  if (b.maxDiscount !== undefined) {
    data.maxDiscount = b.maxDiscount === null || b.maxDiscount === '' ? null : b.maxDiscount;
  }
  if (b.usageLimit !== undefined) data.usageLimit = Number(b.usageLimit);
  if (b.usagePerUser !== undefined) data.usagePerUser = Number(b.usagePerUser);
  if (b.startDate !== undefined) data.startDate = new Date(b.startDate);
  if (b.endDate !== undefined) data.endDate = new Date(b.endDate);
  if (b.isActive !== undefined) data.isActive = b.isActive === true;

  const coupon = await prisma.coupon.update({ where: { id }, data });
  res.json({ coupon: couponPublic(coupon) });
});

// DELETE /api/admin/coupons/:id
// Ma da co nguoi dung -> chi tat (isActive=false) de giu lich su, khong xoa cung.
exports.deleteCoupon = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const coupon = await prisma.coupon.findUnique({
    where: { id },
    include: { _count: { select: { usages: true } } },
  });
  if (!coupon) throw ApiError.notFound('Khong tim thay ma giam gia', 'COUPON_NOT_FOUND');

  if (coupon._count.usages > 0) {
    const updated = await prisma.coupon.update({ where: { id }, data: { isActive: false } });
    return res.json({
      message: 'Ma da duoc su dung nen chi bi tat, khong xoa de giu lich su',
      coupon: couponPublic(updated),
    });
  }

  await prisma.coupon.delete({ where: { id } });
  res.json({ message: 'Da xoa ma giam gia' });
});
