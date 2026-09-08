// server/routes/couponRoutes.js
const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const optionalAuth = require('../middleware/optionalAuth');
const c = require('../controllers/couponController');

const router = express.Router();

// optionalAuth: guest xem duoc muc giam, user dang nhap thi check them gioi han per-user
router.post(
  '/validate',
  optionalAuth,
  [
    body('code').trim().notEmpty().withMessage('Vui long nhap ma giam gia').isLength({ max: 50 }),
    body('cartTotal').isFloat({ min: 0 }).withMessage('Tong gio hang khong hop le').toFloat(),
  ],
  validate,
  c.validate
);

module.exports = router;
