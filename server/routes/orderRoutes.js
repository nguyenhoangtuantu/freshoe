// server/routes/orderRoutes.js
const express = require('express');
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { orderLimiter, otpLimiter } = require('../middleware/rateLimiter');
const c = require('../controllers/orderController');

const router = express.Router();

// Dung chung cho ca dat hang thuong (POST /) va dat hang khach (POST /guest)
const orderBodyValidators = [
  body('shippingAddress').isObject().withMessage('Thieu dia chi giao hang'),
  body('shippingAddress.name').trim().notEmpty().withMessage('Vui long nhap ten nguoi nhan'),
  body('shippingAddress.phone').trim().notEmpty().withMessage('Vui long nhap so dien thoai'),
  body('shippingAddress.street').trim().notEmpty().withMessage('Vui long nhap dia chi'),
  body('shippingAddress.city').trim().notEmpty().withMessage('Vui long nhap tinh/thanh pho'),
  body('shippingAddress.district').optional({ values: 'falsy' }).trim(),
  body('shippingAddress.ward').optional({ values: 'falsy' }).trim(),
  body('paymentMethod')
    .optional()
    .isIn(['cod', 'bank_transfer'])
    .withMessage('Phuong thuc thanh toan khong hop le'),
  body('couponCode').optional({ values: 'falsy' }).trim().isLength({ max: 50 }),
  body('note').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  body('captchaToken').optional().trim(),
];

// ============================================================
// [GUEST CHECKOUT] Khong can dang nhap — PHAI dat TRUOC router.use(auth) ben duoi,
// vi router.use(auth) ap dung cho MOI route duoc khai bao SAU no trong file nay.
// ============================================================

// POST /api/orders/guest — dat hang khong dang nhap. Gio hang gui thang trong body.items
// [SECURITY: INVENTORY DOS DEFENSE] Ap dung orderLimiter + gioi han so luong toi da cho khach vang lai
router.post(
  '/guest',
  orderLimiter,
  [
    body('items').isArray({ min: 1, max: 10 }).withMessage('Gio hang khach vang lai toi da 10 mat hang'),
    body('items.*.productId').isInt({ min: 1 }).withMessage('productId khong hop le').toInt(),
    body('items.*.size').trim().notEmpty().withMessage('Thieu size'),
    body('items.*.quantity').isInt({ min: 1, max: 5 }).withMessage('So luong tu 1 den 5 doi moi mau cho khach vang lai').toInt(),
    body('contact').isObject().withMessage('Thieu thong tin lien he'),
    body('contact.name').trim().notEmpty().withMessage('Vui long nhap ho ten').isLength({ max: 100 }),
    body('contact.email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
    body('contact.phone').trim().notEmpty().withMessage('Vui long nhap so dien thoai').isLength({ max: 20 }),
    ...orderBodyValidators,
  ],
  validate,
  c.createGuestOrder
);

// GET /api/orders/lookup?orderNumber=...&email=... — tra cuu 1 don khong can dang nhap
// Dat TRUOC "/:id" cua nhanh da-dang-nhap ben duoi de khong bi hieu nham "lookup" la 1 order id.
router.get(
  '/lookup',
  [
    query('orderNumber').trim().notEmpty().withMessage('Thieu ma don hang'),
    query('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
  ],
  validate,
  c.lookupOrder
);

// POST /api/orders/lookup/send-link — [MAGIC LINK] Gui link tra cuu all don hang
router.post(
  '/lookup/send-link',
  otpLimiter,
  [
    body('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
  ],
  validate,
  c.sendMagicLookupLink
);

// POST /api/orders/lookup/verify — [MAGIC LINK] Xac thuc link va tra ve tat ca don hang
router.post(
  '/lookup/verify',
  [
    body('token').trim().notEmpty().withMessage('Thieu token xac thuc'),
  ],
  validate,
  c.verifyMagicLookupLink
);

// ============================================================
// Tu day tro di: bat buoc dang nhap
// ============================================================
router.use(auth);

router.post('/', orderLimiter, orderBodyValidators, validate, c.createOrder);

router.get('/', c.listOrders);

router.get('/:id', [param('id').isInt({ min: 1 }).toInt()], validate, c.getOrder);

router.put('/:id/cancel', [param('id').isInt({ min: 1 }).toInt()], validate, c.cancelOrder);

module.exports = router;
