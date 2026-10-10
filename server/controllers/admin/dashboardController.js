// server/controllers/admin/dashboardController.js
// Chuc nang: Thong ke tong quan cho trang Admin Dashboard.
// - Tong doanh thu (chi tinh don chua huy)
// - Tong so don hang, san pham dang ban, nguoi dung
// - So luong bien the sap het hang (stock <= 5)
// - Phan bo don hang theo tung trang thai
// - 10 don hang gan nhat
const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const { toNum } = require('../../utils/money');
const { orderSummary } = require('../../utils/serializers');

// Don da huy khong tinh vao doanh thu
const REVENUE_STATUSES = ['pending', 'confirmed', 'shipping', 'delivered'];
const ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'];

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
