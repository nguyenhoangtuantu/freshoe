// server/controllers/admin/orderAdminController.js
// Chuc nang: Quan ly don hang phia Admin.
// - Lay danh sach don hang voi filter theo trang thai / tim kiem + phan trang
// - Lay chi tiet 1 don hang
// - Cap nhat trang thai don hang theo luong hop le:
//     pending -> confirmed -> shipping -> delivered
//     pending/confirmed -> cancelled (tu dong hoan ton kho)
const { Prisma } = require('@prisma/client');
const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { orderFull } = require('../../utils/serializers');
const { restoreStock } = require('../orderController');

const ALLOWED_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['delivered'],
  delivered: [],
  cancelled: [],
};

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
