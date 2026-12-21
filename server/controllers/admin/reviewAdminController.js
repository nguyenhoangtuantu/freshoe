const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const refreshReviewStats = require('../../utils/reviewStats');

exports.list = asyncHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const limit = 10;
  const { q, state, rating } = req.query;
  const where = {};
  if (rating) where.rating = Number(rating);
  if (state === 'pending') where.adminReply = null;
  if (state === 'replied') where.adminReply = { not: null };
  if (q) {
    const match = { contains: q, mode: 'insensitive' };
    where.OR = [{ comment: match }, { product: { title: match } }, { user: { name: match } }];
  }
  const [total, reviews] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where, skip: (page - 1) * limit, take: limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, rating: true, comment: true, createdAt: true, adminReply: true, repliedAt: true,
        user: { select: { name: true } },
        product: { select: { id: true, title: true, handle: true, isActive: true } },
      },
    }),
  ]);
  res.set('Cache-Control', 'private, no-store');
  res.json({ reviews, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
});

exports.reply = asyncHandler(async (req, res) => {
  await prisma.review.update({
    where: { id: req.params.id },
    data: { adminReply: req.body.reply, repliedAt: new Date() },
  });
  res.status(204).end();
});

exports.remove = asyncHandler(async (req, res) => {
  await prisma.$transaction(async tx => {
    const { productId } = await tx.review.delete({ where: { id: req.params.id } });
    await refreshReviewStats(tx, productId);
  });
  res.status(204).end();
});
