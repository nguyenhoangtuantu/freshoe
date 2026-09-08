// server/routes/orderRoutes.js
const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const c = require('../controllers/orderController');

const router = express.Router();

router.use(auth);

router.post(
  '/',
  [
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
  ],
  validate,
  c.createOrder
);

router.get('/', c.listOrders);

router.get('/:id', [param('id').isInt({ min: 1 }).toInt()], validate, c.getOrder);

router.put('/:id/cancel', [param('id').isInt({ min: 1 }).toInt()], validate, c.cancelOrder);

module.exports = router;
