// server/controllers/admin/categoryAdminController.js
// Chuc nang: Quan ly Danh muc san pham (Category CRUD) cho Admin
const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { uniqueSlug } = require('../../utils/slug');

// GET /api/admin/categories
exports.listCategories = asyncHandler(async (req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { products: { where: { isActive: true } } } },
    },
  });

  res.json({ categories });
});

// POST /api/admin/categories
exports.createCategory = asyncHandler(async (req, res) => {
  const { name, description, imageUrl, sortOrder } = req.body;
  const trimmedName = String(name || '').trim();

  // Tao slug duy nhat tu ten danh muc
  const slug = await uniqueSlug(trimmedName, async (candidate) => {
    const existing = await prisma.category.findUnique({ where: { slug: candidate } });
    return !!existing;
  });

  const category = await prisma.category.create({
    data: {
      name: trimmedName,
      slug,
      description: description ? String(description).trim() : null,
      imageUrl: imageUrl ? String(imageUrl).trim() : null,
      sortOrder: sortOrder !== undefined ? Number(sortOrder) || 0 : 0,
    },
    include: {
      _count: { select: { products: true } },
    },
  });

  res.status(201).json({ category });
});

// PUT /api/admin/categories/:id
exports.updateCategory = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Khong tim thay danh muc', 'CATEGORY_NOT_FOUND');

  const { name, description, imageUrl, sortOrder } = req.body;
  const data = {};

  if (name !== undefined) {
    const trimmed = String(name).trim();
    data.name = trimmed;
    // Neu doi ten thi cap nhat slug moi duy nhat (tru chinh no)
    data.slug = await uniqueSlug(trimmed, async (candidate) => {
      const found = await prisma.category.findFirst({
        where: { slug: candidate, NOT: { id } },
      });
      return !!found;
    });
  }

  if (description !== undefined) data.description = description ? String(description).trim() : null;
  if (imageUrl !== undefined) data.imageUrl = imageUrl ? String(imageUrl).trim() : null;
  if (sortOrder !== undefined) data.sortOrder = Number(sortOrder) || 0;

  const category = await prisma.category.update({
    where: { id },
    data,
    include: {
      _count: { select: { products: true } },
    },
  });

  res.json({ category });
});

// DELETE /api/admin/categories/:id
exports.deleteCategory = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Khong tim thay danh muc', 'CATEGORY_NOT_FOUND');

  // [EDGE CASE AN TOAN: FOREIGN KEY SAFETY]
  // Chuyen categoryId cua cac san pham thuoc danh muc nay ve null truoc khi xoa danh muc
  await prisma.$transaction([
    prisma.product.updateMany({
      where: { categoryId: id },
      data: { categoryId: null },
    }),
    prisma.category.delete({ where: { id } }),
  ]);

  res.json({ message: 'Da xoa danh muc', id });
});
