// server/controllers/couponController.js
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { toNum } = require('../utils/money');
const { checkCouponRules } = require('../utils/coupon');

// POST /api/coupons/validate
// Middleware: optionalAuth — guest van xem duoc muc giam, user thi check them gioi han per-user.
// Day CHI la buoc xem truoc. Viec tru luot that su dien ra atomic trong POST /api/orders.
exports.validate = asyncHandler(async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const cartTotal = Number(req.body.cartTotal || 0);

  const coupon = await prisma.coupon.findUnique({ where: { code } });

  const check = checkCouponRules(coupon, cartTotal);
  if (!check.ok) {
    return res.status(400).json({ valid: false, error: check.message, code: check.code });
  }

  // [FIX 3.2] Da dang nhap -> doi chieu bang CouponUsage
  if (req.user) {
    const usage = await prisma.couponUsage.findUnique({
      where: { couponId_userId: { couponId: coupon.id, userId: req.user.id } },
    });

    if (usage && usage.usedCount >= coupon.usagePerUser) {
      return res.status(400).json({
        valid: false,
        error: 'Ban da dung ma nay roi',
        code: 'COUPON_PER_USER_LIMIT',
      });
    }
  }

  res.json({
    valid: true,
    discount: toNum(check.discount),
    message: 'Ap dung ma ' + coupon.code + ' thanh cong',
    coupon: {
      code: coupon.code,
      type: coupon.type,
      value: toNum(coupon.value),
      minOrderAmount: toNum(coupon.minOrderAmount),
      maxDiscount: toNum(coupon.maxDiscount),
    },
  });
});
