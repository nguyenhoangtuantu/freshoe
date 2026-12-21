// server/routes/reviewRoutes.js
const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const c = require('../controllers/reviewController');

const router = express.Router();

router.get('/:productId/access', auth, param('productId').isInt({ min: 1 }).toInt(), validate, c.access);
router.get('/:productId', [param('productId').isInt({ min: 1 }).toInt()], validate, c.listByProduct);

router.post(
  '/',
  auth,
  [
    body('productId').isInt({ min: 1 }).withMessage('productId khong hop le').toInt(),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Danh gia tu 1 den 5 sao').toInt(),
    body('comment').optional({ values: 'falsy' }).trim().isLength({ max: 1000 }).withMessage('Nhan xet toi da 1000 ky tu'),
  ],
  validate,
  c.create
);

module.exports = router;
