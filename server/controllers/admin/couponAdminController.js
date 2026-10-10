// server/controllers/admin/couponAdminController.js
// Chuc nang: Quan ly ma giam gia phia Admin.
// - Lay danh sach tat ca coupon (kem so luot da dung)
// - Tao moi coupon (kiem tra trung code)
// - Cap nhat thong tin coupon
// - Xoa coupon:
//     + Neu chua co ai dung -> xoa cung
//     + Neu da co luot dung -> chi tat (isActive=false) de giu lich su
const prisma = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { couponPublic } = require('../../utils/serializers');

// GET /api/admin/coupons
exports.listCoupons = asyncHandler(async (req, res) => {
  const coupons = await prisma.coupon.findMany({
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { usages: true } } },
  });

  res.json({
    coupons: coupons.map((c) => ({ ...couponPublic(c), usersUsed: c._count.usages })),
  });
});

// POST /api/admin/coupons
exports.createCoupon = asyncHandler(async (req, res) => {
  const b = req.body;
  const code = String(b.code).trim().toUpperCase();

  const existing = await prisma.coupon.findUnique({ where: { code }, select: { id: true } });
  if (existing) throw ApiError.conflict('Ma giam gia nay da ton tai', 'CODE_TAKEN');

  const coupon = await prisma.coupon.create({
    data: {
      code,
      type: b.type,
      value: b.value,
      minOrderAmount: b.minOrderAmount === undefined ? 0 : b.minOrderAmount,
      maxDiscount: b.maxDiscount === undefined || b.maxDiscount === null || b.maxDiscount === '' ? null : b.maxDiscount,
      usageLimit: b.usageLimit === undefined ? 100 : Number(b.usageLimit),
      usagePerUser: b.usagePerUser === undefined ? 1 : Number(b.usagePerUser),
      startDate: new Date(b.startDate),
      endDate: new Date(b.endDate),
      isActive: b.isActive === undefined ? true : b.isActive === true,
    },
  });

  res.status(201).json({ coupon: couponPublic(coupon) });
});

// PUT /api/admin/coupons/:id
exports.updateCoupon = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;

  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Khong tim thay ma giam gia', 'COUPON_NOT_FOUND');

  const data = {};
  if (b.code !== undefined) {
    const code = String(b.code).trim().toUpperCase();
    const taken = await prisma.coupon.findFirst({ where: { code, NOT: { id } }, select: { id: true } });
    if (taken) throw ApiError.conflict('Ma giam gia nay da ton tai', 'CODE_TAKEN');
    data.code = code;
  }
  if (b.type !== undefined) data.type = b.type;
  if (b.value !== undefined) data.value = b.value;
  if (b.minOrderAmount !== undefined) data.minOrderAmount = b.minOrderAmount;
  if (b.maxDiscount !== undefined) {
    data.maxDiscount = b.maxDiscount === null || b.maxDiscount === '' ? null : b.maxDiscount;
  }
  if (b.usageLimit !== undefined) data.usageLimit = Number(b.usageLimit);
  if (b.usagePerUser !== undefined) data.usagePerUser = Number(b.usagePerUser);
  if (b.startDate !== undefined) data.startDate = new Date(b.startDate);
  if (b.endDate !== undefined) data.endDate = new Date(b.endDate);
  if (b.isActive !== undefined) data.isActive = b.isActive === true;

  const coupon = await prisma.coupon.update({ where: { id }, data });
  res.json({ coupon: couponPublic(coupon) });
});

// DELETE /api/admin/coupons/:id
// Ma da co nguoi dung -> chi tat (isActive=false) de giu lich su, khong xoa cung.
exports.deleteCoupon = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const coupon = await prisma.coupon.findUnique({
    where: { id },
    include: { _count: { select: { usages: true } } },
  });
  if (!coupon) throw ApiError.notFound('Khong tim thay ma giam gia', 'COUPON_NOT_FOUND');

  if (coupon._count.usages > 0) {
    const updated = await prisma.coupon.update({ where: { id }, data: { isActive: false } });
    return res.json({
      message: 'Ma da duoc su dung nen chi bi tat, khong xoa de giu lich su',
      coupon: couponPublic(updated),
    });
  }

  await prisma.coupon.delete({ where: { id } });
  res.json({ message: 'Da xoa ma giam gia' });
});
