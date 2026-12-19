// server/routes/orderRoutes.js
const express = require('express');
const { body, param, query } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const { orderLimiter, otpLimiter } = require('../middleware/rateLimiter');
const c = require('../controllers/orderController');

const router = express.Router();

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
