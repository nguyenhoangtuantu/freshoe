// server/routes/adminRoutes.js
const express = require('express');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const c = require('../controllers/admin');

const router = express.Router();

// Moi route ben duoi: phai dang nhap VA phai la admin
router.use(auth, admin);

const idParam = [param('id').isInt({ min: 1 }).toInt()];

// ---------- Dashboard ----------
router.get('/dashboard', c.dashboard);

// ---------- Products ----------
// express-validator chain la object MUTABLE: goi .optional() se sua luon chain goc.
// Neu dung chung 1 mang cho ca POST va PUT thi PUT se lam hong validation cua POST.
// => moi lan can la sinh ra bo chain moi.
const productBody = (optional = false) => {
  const chains = [
    body('title').trim().notEmpty().withMessage('Vui long nhap ten san pham').isLength({ max: 200 }),
    body('price').isFloat({ min: 0 }).withMessage('Gia khong hop le'),
    body('compareAtPrice').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Gia goc khong hop le'),
    body('gender').optional().isIn(['mens', 'womens', 'unisex', 'kids', 'toddler']).withMessage('Gender khong hop le'),
    body('categoryId').optional({ values: 'null' }).isInt({ min: 1 }),
    body('variants').optional().isArray({ max: 50 }),
    body('variants.*.size').trim().notEmpty().withMessage('Size khong duoc rong'),
    body('variants.*.stock').isInt({ min: 0, max: 100000 }).withMessage('Ton kho khong hop le'),
    body('imageUrls').optional().isArray({ max: 20 }),
    body('imageUrls.*').isURL().withMessage('URL anh khong hop le'),
  ];
  return optional ? chains.map((chain) => chain.optional()) : chains;
};

router.get('/products', c.listProducts);
router.get('/products/:id', idParam, validate, c.getProduct);
router.post('/products', productBody(), validate, c.createProduct);

router.put(
  '/products/:id',
  idParam,
  // Sua thi moi truong deu optional, nhung neu co gui thi van phai dung dinh dang
  productBody(true),
  validate,
  c.updateProduct
);

router.delete('/products/:id', idParam, validate, c.deleteProduct);

router.put(
  '/products/:id/stock',
  idParam,
  [
    body('variants').isArray({ min: 1, max: 50 }).withMessage('Thieu danh sach variants'),
    body('variants.*.size').trim().notEmpty(),
    body('variants.*.stock').isInt({ min: 0, max: 100000 }).toInt(),
  ],
  validate,
  c.updateStock
);

// ---------- Categories ----------
router.get('/categories', c.listCategories);
router.post(
  '/categories',
  [
    body('name').trim().notEmpty().withMessage('Vui long nhap ten danh muc').isLength({ max: 100 }).withMessage('Ten danh muc toi da 100 ky tu'),
    body('description').optional({ values: 'null' }).trim().isLength({ max: 500 }),
    body('imageUrl').optional({ values: 'null' }).trim(),
    body('sortOrder').optional().isInt({ min: 0, max: 10000 }).toInt(),
  ],
  validate,
  c.createCategory
);

router.put(
  '/categories/:id',
  idParam,
  [
    body('name').optional().trim().notEmpty().withMessage('Ten danh muc khong duoc de trong').isLength({ max: 100 }).withMessage('Ten danh muc toi da 100 ky tu'),
    body('description').optional({ values: 'null' }).trim().isLength({ max: 500 }),
    body('imageUrl').optional({ values: 'null' }).trim(),
    body('sortOrder').optional().isInt({ min: 0, max: 10000 }).toInt(),
  ],
  validate,
  c.updateCategory
);

router.delete('/categories/:id', idParam, validate, c.deleteCategory);

// ---------- Orders ----------
router.get('/orders', c.listOrders);
router.get('/orders/:id', idParam, validate, c.getOrder);

router.put(
  '/orders/:id/status',
  idParam,
  [
    body('status')
      .isIn(['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'])
      .withMessage('Trang thai khong hop le'),
  ],
  validate,
  c.updateOrderStatus
);

// ---------- Users ----------
router.get('/users', c.listUsers);

// ---------- Coupons ----------
const couponBody = (optional = false) => {
  const chains = [
    body('code').trim().notEmpty().withMessage('Vui long nhap ma').isLength({ max: 50 }),
    body('type').isIn(['percent', 'fixed']).withMessage('Loai ma phai la percent hoac fixed'),
    body('value').isFloat({ min: 0 }).withMessage('Gia tri giam khong hop le'),
    body('minOrderAmount').optional().isFloat({ min: 0 }),
    body('maxDiscount').optional({ values: 'null' }).isFloat({ min: 0 }),
    body('usageLimit').optional().isInt({ min: 1 }),
    body('usagePerUser').optional().isInt({ min: 1 }),
    body('startDate').isISO8601().withMessage('Ngay bat dau khong hop le'),
    body('endDate')
      .isISO8601()
      .withMessage('Ngay ket thuc khong hop le')
      .custom((value, { req }) => {
        // Khi PUT chi gui endDate, lay startDate cu trong DB de so sanh o controller.
        if (req.body.startDate && new Date(value) <= new Date(req.body.startDate)) {
          throw new Error('Ngay ket thuc phai sau ngay bat dau');
        }
        return true;
      }),
  ];
  return optional ? chains.map((chain) => chain.optional()) : chains;
};

router.get('/coupons', c.listCoupons);
router.post('/coupons', couponBody(), validate, c.createCoupon);
router.put('/coupons/:id', idParam, couponBody(true), validate, c.updateCoupon);
router.delete('/coupons/:id', idParam, validate, c.deleteCoupon);

module.exports = router;
