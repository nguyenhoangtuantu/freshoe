// server/controllers/categoryController.js
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/categories
exports.list = asyncHandler(async (req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: {
      // Chi dem SP dang ban
      _count: { select: { products: { where: { isActive: true } } } },
    },
  });

  res.json({
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      sortOrder: c.sortOrder,
      _count: { products: c._count.products },
    })),
  });
});
