// server/routes/authRoutes.js
const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const auth = require('../middleware/auth');
const verifyCsrf = require('../middleware/csrf');
const { otpLimiter } = require('../middleware/rateLimiter');
const c = require('../controllers/authController');

const router = express.Router();

router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Vui long nhap ho ten').isLength({ max: 100 }),
    body('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
    body('password').isLength({ min: 6, max: 72 }).withMessage('Mat khau toi thieu 6 ky tu'),
    body('phone').optional({ values: 'falsy' }).trim().isLength({ max: 20 }),
    body('otp').optional({ values: 'falsy' }).trim().isLength({ min: 6, max: 6 }).withMessage('Ma OTP phai co 6 chu so'),
  ],
  validate,
  c.register
);

router.post(
  '/send-otp',
  otpLimiter,
  [
    body('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
    body('purpose').optional().isIn(['guest_upgrade', 'registration', 'register', 'reset_password']),
  ],
  validate,
  c.sendOtp
);

router.post(
  '/forgot-password',
  otpLimiter,
  [
    body('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
  ],
  validate,
  c.forgotPassword
);

router.post(
  '/verify-reset-otp',
  [
    body('email').isEmail().normalizeEmail({ gmail_remove_dots: false }),
    body('otp').isString().matches(/^[0-9]{6}$/),
  ],
  validate,
  c.verifyResetOtp
);

router.post(
  '/reset-password',
  [
    body('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
    body('resetToken').isString().matches(/^[a-f0-9]{64}$/),
    body('newPassword').isLength({ min: 6, max: 72 }).withMessage('Mat khau toi thieu 6 ky tu'),
  ],
  validate,
  c.resetPassword
);

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Email khong hop le').normalizeEmail({ gmail_remove_dots: false }),
    body('password').notEmpty().withMessage('Vui long nhap mat khau'),
  ],
  validate,
  c.login
);

router.get('/me', auth, c.me);

router.post('/logout', c.logout);

router.put(
  '/profile',
  auth,
  verifyCsrf,
  [
    body('name').optional().trim().notEmpty().withMessage('Ho ten khong duoc rong').isLength({ max: 100 }),
    body('phone').optional({ values: 'null' }).trim().isLength({ max: 20 }),
    body('address').optional({ values: 'null' }).isObject().withMessage('Dia chi phai la object'),
  ],
  validate,
  c.updateProfile
);

module.exports = router;
