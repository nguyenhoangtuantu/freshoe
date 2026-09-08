// server/controllers/productController.js
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { productCard, productFull } = require('../utils/serializers');

// FE gui checkbox nhieu gia tri: ?gender=mens,womens -> { in: ['mens','womens'] }
// 1 gia tri thi tra ve equals cho query nhanh hon
function multiFilter(raw) {
  if (!raw) return undefined;
  const values = String(raw)
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  if (values.length === 0) return undefined;
  return values.length === 1 ? values[0] : { in: values };
}

const SORT_MAP = {
  price_asc: [{ price: 'asc' }, { id: 'asc' }],
  price_desc: [{ price: 'desc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  rating: [{ rating: 'desc' }, { reviewCount: 'desc' }, { id: 'asc' }],
  featured: [{ featured: 'desc' }, { createdAt: 'desc' }],
};

// GET /api/products
// Gop het: list + filter + search (?q=) + featured (?featured=true) trong 1 endpoint
exports.list = asyncHandler(async (req, res) => {
  const { gender, material, hue, minPrice, maxPrice, sort, category, featured, q } = req.query;

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(60, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const skip = (page - 1) * limit;

  const where = { isActive: true }; // [FIX 3.3] khong bao gio tra SP da soft-delete

  const genderFilter = multiFilter(gender);
  if (genderFilter) where.gender = genderFilter;

  const materialFilter = multiFilter(material);
  if (materialFilter) where.material = materialFilter;

  const hueFilter = multiFilter(hue);
  if (hueFilter) where.hue = hueFilter;

  if (category) where.category = { slug: String(category).toLowerCase() };

  if (featured === 'true') where.featured = true;

  if (q && String(q).trim()) {
    const term = String(q).trim();
    where.OR = [
      { title: { contains: term, mode: 'insensitive' } },
      { description: { contains: term, mode: 'insensitive' } },
    ];
  }

  const min = minPrice !== undefined && minPrice !== '' ? Number(minPrice) : null;
  const max = maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;
  if ((min !== null && !Number.isNaN(min)) || (max !== null && !Number.isNaN(max))) {
    where.price = {};
    if (min !== null && !Number.isNaN(min)) where.price.gte = min;
    if (max !== null && !Number.isNaN(max)) where.price.lte = max;
  }

  const orderBy = SORT_MAP[sort] || SORT_MAP.newest;

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        // Chi lay 2 anh dau: anh 1 mac dinh, anh 2 cho hieu ung hover
        images: {
          where: { position: { in: [1, 2] } },
          orderBy: { position: 'asc' },
          select: { id: true, url: true, position: true },
        },
      },
    }),
  ]);

  res.json({
    products: products.map(productCard),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
});

// GET /api/products/:handle
exports.detail = asyncHandler(async (req, res) => {
  const product = await prisma.product.findUnique({
    where: { handle: req.params.handle },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      variants: { orderBy: { id: 'asc' } },
      images: { orderBy: { position: 'asc' } },
    },
  });

  if (!product || !product.isActive) {
    throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');
  }

  // 4 SP lien quan: uu tien cung silhouette, thieu bao nhieu thi bu bang cung gender.
  // Tach 2 query vi SQL khong the "order by do khop" mot cach on dinh.
  const cardInclude = {
    images: {
      where: { position: { in: [1, 2] } },
      orderBy: { position: 'asc' },
      select: { id: true, url: true, position: true },
    },
  };

  const related = product.silhouette
    ? await prisma.product.findMany({
        where: { isActive: true, id: { not: product.id }, silhouette: product.silhouette },
        orderBy: [{ rating: 'desc' }, { reviewCount: 'desc' }],
        take: 4,
        include: cardInclude,
      })
    : [];

  if (related.length < 4) {
    const excludeIds = [product.id, ...related.map((r) => r.id)];
    const filler = await prisma.product.findMany({
      where: { isActive: true, id: { notIn: excludeIds }, gender: product.gender },
      orderBy: [{ rating: 'desc' }, { reviewCount: 'desc' }],
      take: 4 - related.length,
      include: cardInclude,
    });
    related.push(...filler);
  }

  res.json({
    product: productFull(product),
    relatedProducts: related.map(productCard),
  });
});

// GET /api/products/filters/options
// Tra ve cac gia tri co that trong DB de FE dung ve sidebar filter (khong hardcode)
exports.filterOptions = asyncHandler(async (req, res) => {
  const [genders, materials, hues, priceAgg] = await Promise.all([
    prisma.product.groupBy({ by: ['gender'], where: { isActive: true }, _count: true }),
    prisma.product.groupBy({ by: ['material'], where: { isActive: true }, _count: true }),
    prisma.product.groupBy({ by: ['hue'], where: { isActive: true }, _count: true }),
    prisma.product.aggregate({ where: { isActive: true }, _min: { price: true }, _max: { price: true } }),
  ]);

  const clean = (rows, key) =>
    rows
      .filter((r) => r[key])
      .map((r) => ({ value: r[key], count: r._count }))
      .sort((a, b) => b.count - a.count);

  res.json({
    genders: clean(genders, 'gender'),
    materials: clean(materials, 'material'),
    hues: clean(hues, 'hue'),
    priceRange: {
      min: Math.floor(Number(priceAgg._min.price ?? 0)),
      max: Math.ceil(Number(priceAgg._max.price ?? 0)),
    },
  });
});
