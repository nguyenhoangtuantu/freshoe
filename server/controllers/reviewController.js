// server/controllers/reviewController.js
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');


function publicReview(r) {
  return {
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    user: { name: r.user ? r.user.name : 'Khach' }, // KHONG lo email nguoi danh gia
  };
}

// GET /api/reviews/:productId
exports.listByProduct = asyncHandler(async (req, res) => {
  const productId = Number(req.params.productId);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true },
  });
  if (!product) throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');

  const [reviews, agg, breakdown] = await Promise.all([
    prisma.review.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { user: { select: { name: true } } },
    }),
    prisma.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: true }),
    prisma.review.groupBy({ by: ['rating'], where: { productId }, _count: true }),
  ]);

  // {5: n, 4: n, ...} cho thanh bieu do phan bo sao
  const ratingBreakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of breakdown) ratingBreakdown[row.rating] = row._count;

  res.json({
    reviews: reviews.map(publicReview),
    averageRating: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : 0,
    totalReviews: agg._count,
    ratingBreakdown,
    pagination: { page, limit, total: agg._count, totalPages: Math.ceil(agg._count / limit) || 1 },
  });
});

// POST /api/reviews
exports.create = asyncHandler(async (req, res) => {
  const productId = Number(req.body.productId);
  const rating = Number(req.body.rating);
  const comment = req.body.comment ? String(req.body.comment).trim() : null;
  const userId = req.user.id;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, isActive: true },
  });
  if (!product || !product.isActive) {
    throw ApiError.notFound('Khong tim thay san pham', 'PRODUCT_NOT_FOUND');
  }

  // [SECURITY: VERIFIED PURCHASE CHECK — CHONG DANH GIA AO & REVIEW BOMBING]
  // Chi cho phep danh gia khi nguoi dung da tung mua va nhan hang thanh cong (status === 'delivered')
  const deliveredOrder = await prisma.order.findFirst({
    where: {
      userId,
      status: 'delivered',
      items: {
        some: {
          productId,
        },
      },
    },
  });

  if (!deliveredOrder) {
    throw ApiError.forbidden(
      'Ban chi co the danh gia san pham sau khi da mua va nhan hang thanh cong',
      'PURCHASE_REQUIRED'
    );
  }

  // Kiem tra da tung danh gia truoc do chua
  const existingReview = await prisma.review.findUnique({
    where: { userId_productId: { userId, productId } },
  });
  if (existingReview) {
    throw ApiError.conflict('Ban da danh gia san pham nay roi', 'ALREADY_REVIEWED');
  }

  // [v3.1 FIX I] Tao review + tinh lai rating trong CUNG transaction.
  // Neu 2 nguoi review cung luc, rating tong khong bi tinh sai.
  try {
    const created = await prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: { userId, productId, rating, comment },
        include: { user: { select: { name: true } } },
      });

      const agg = await tx.review.aggregate({
        where: { productId },
        _avg: { rating: true },
        _count: true,
      });

      await tx.product.update({
        where: { id: productId },
        data: {
          rating: Math.round(agg._avg.rating * 10) / 10,
          reviewCount: agg._count,
        },
      });

      return { review, agg };
    });

    res.status(201).json({
      review: publicReview(created.review),
      averageRating: Math.round(created.agg._avg.rating * 10) / 10,
      totalReviews: created.agg._count,
    });
  } catch (err) {
    // @@unique([userId, productId]) — 1 nguoi chi danh gia 1 lan
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw ApiError.conflict('Ban da danh gia san pham nay roi', 'ALREADY_REVIEWED');
    }
    throw err;
  }
});
