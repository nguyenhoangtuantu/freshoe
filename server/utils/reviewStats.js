// Both review writes lock the same product before reading its new rating.
async function refreshReviewStats(tx, productId) {
  await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR NO KEY UPDATE`;
  const agg = await tx.review.aggregate({
    where: { productId }, _avg: { rating: true }, _count: true,
  });
  const rating = Math.round((agg._avg.rating ?? 0) * 10) / 10;
  await tx.product.update({
    where: { id: productId }, data: { rating, reviewCount: agg._count },
  });
  return agg;
}

module.exports = refreshReviewStats;
