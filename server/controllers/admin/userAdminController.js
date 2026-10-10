// server/controllers/admin/userAdminController.js
// Chuc nang: Quan ly nguoi dung phia Admin.
// - Lay danh sach tai khoan (ca tai khoan that va khach vang lai isGuest)
// - Ho tro filter theo ten/email, role, isGuest + phan trang
// - KHONG bao gio tra ra password
const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');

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
