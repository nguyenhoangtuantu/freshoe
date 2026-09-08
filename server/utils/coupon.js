// server/utils/coupon.js
// Logic kiem tra + tinh giam gia — DUNG CHUNG cho couponController.validate va orderController.create
// => 2 noi khong bao gio lech nhau.
const { D, round2 } = require('./money');

// Kiem tra cac dieu kien KHONG phu thuoc user (active, ngay, tong luot, min order)
// Tra ve { ok: false, code, message } hoac { ok: true, discount: Decimal }
function checkCouponRules(coupon, cartTotal) {
  if (!coupon || !coupon.isActive) {
    return { ok: false, code: 'INVALID_COUPON', message: 'Ma giam gia khong ton tai hoac da bi tat' };
  }

  const now = new Date();
  if (now < new Date(coupon.startDate)) {
    return { ok: false, code: 'COUPON_NOT_STARTED', message: 'Ma giam gia chua den ngay su dung' };
  }
  if (now > new Date(coupon.endDate)) {
    return { ok: false, code: 'COUPON_EXPIRED', message: 'Ma giam gia da het han' };
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, code: 'COUPON_EXHAUSTED', message: 'Ma giam gia da het luot su dung' };
  }
  if (D(cartTotal).lt(D(coupon.minOrderAmount))) {
    return {
      ok: false,
      code: 'MIN_ORDER_NOT_MET',
      message: `Don hang toi thieu $${D(coupon.minOrderAmount).toFixed(2)} moi dung duoc ma nay`,
    };
  }

  return { ok: true, discount: calculateDiscount(coupon, cartTotal) };
}

// percent: MIN(cartTotal * value/100, maxDiscount || vo cuc)
// fixed:   value
// Luon clamp <= cartTotal de tong tien khong bao gio am
function calculateDiscount(coupon, cartTotal) {
  const total = D(cartTotal);
  let discount;

  if (coupon.type === 'percent') {
    discount = total.mul(D(coupon.value)).div(100);
    if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
      const cap = D(coupon.maxDiscount);
      if (discount.gt(cap)) discount = cap;
    }
  } else {
    discount = D(coupon.value);
  }

  if (discount.gt(total)) discount = total; // khong giam qua tien hang
  if (discount.lt(0)) discount = D(0);

  return round2(discount);
}

module.exports = { checkCouponRules, calculateDiscount };
