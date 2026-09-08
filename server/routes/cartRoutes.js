// server/routes/cartRoutes.js
// Tat ca deu can dang nhap. Guest giu gio o localStorage phia FE.
const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const c = require('../controllers/cartController');

const router = express.Router();

router.use(auth); // ap dung cho moi route ben duoi

router.get('/', c.getCart);

router.post(
  '/add',
  [
    body('productId').isInt({ min: 1 }).withMessage('productId khong hop le').toInt(),
    body('size').trim().notEmpty().withMessage('Vui long chon size'),
    body('quantity').optional().isInt({ min: 1, max: 99 }).withMessage('So luong tu 1 den 99').toInt(),
  ],
  validate,
  c.addItem
);

router.put(
  '/update',
  [
    body('cartItemId').isInt({ min: 1 }).withMessage('cartItemId khong hop le').toInt(),
    body('quantity').isInt({ min: 0, max: 99 }).withMessage('So luong tu 0 den 99').toInt(),
  ],
  validate,
  c.updateItem
);

router.delete(
  '/remove/:cartItemId',
  [param('cartItemId').isInt({ min: 1 }).withMessage('cartItemId khong hop le').toInt()],
  validate,
  c.removeItem
);

router.delete('/clear', c.clearCart);

// [FIX 3.1] merge gio guest vao DB — nam chung router voi /cart (nhu dac ta muc 5.0)
router.post(
  '/merge',
  [
    body('items').isArray({ max: 100 }).withMessage('items phai la mang'),
    body('items.*.productId').isInt({ min: 1 }).toInt(),
    body('items.*.size').trim().notEmpty(),
    body('items.*.quantity').isInt({ min: 1, max: 99 }).toInt(),
  ],
  validate,
  c.mergeCart
);

module.exports = router;
