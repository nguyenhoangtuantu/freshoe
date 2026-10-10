// server/controllers/admin/productAdminController.js
// Chuc nang: Quan ly san pham phia Admin.
// - Lay danh sach tat ca san pham (ke ca da soft-delete), ho tro filter + phan trang
// - Lay chi tiet 1 san pham (bao gom variants va images)
// - Tao moi san pham (kem variants va imageUrls)
// - Cap nhat san pham: thong tin co ban, thay the toan bo variants / imageUrls neu duoc gui len
// - Soft-delete san pham (isActive=false) + don gio hang cua moi nguoi
// - Cap nhat ton kho rieng biet (upsert tung variant theo size)
const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { uniqueSlug } = require('../../utils/slug');
const { productFull } = require('../../utils/serializers');

const ADMIN_PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  variants: { orderBy: { id: 'asc' } },
  images: { orderBy: { position: 'asc' } },
};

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

// DELETE /api/admin/products/:id — SOFT DELETE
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
