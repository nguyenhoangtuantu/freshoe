// server/middleware/rateLimiter.js
// Cac muc gioi han lay tu env de moi moi truong dat khac nhau
// (dev/test can noi tay hon production). Mac dinh dung theo dac ta.
const rateLimit = require('express-rate-limit');

const num = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const WINDOW_MS = num(process.env.RATE_LIMIT_WINDOW_MINUTES, 15) * 60 * 1000;

// Chung cho tat ca API
const generalLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: num(process.env.RATE_LIMIT_MAX, 200),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Ban gui qua nhieu request, thu lai sau', code: 'RATE_LIMITED' },
});

// Rieng cho login (chong brute-force)
const authLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: num(process.env.LOGIN_RATE_LIMIT_MAX, 10),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // dang nhap dung thi khong tinh luot
  message: { error: 'Dang nhap sai qua nhieu lan, thu lai sau 15 phut', code: 'RATE_LIMITED' },
});

// Rieng cho dang ky (chat hon: chong spam tao tai khoan)
const registerLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: num(process.env.REGISTER_RATE_LIMIT_MAX, process.env.NODE_ENV === 'production' ? 5 : 50),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Tao tai khoan qua nhieu lan, thu lai sau 15 phut', code: 'RATE_LIMITED' },
});

// Rieng cho gui OTP (chong spam bom mail / brute force)
const otpLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: num(process.env.OTP_RATE_LIMIT_MAX, process.env.NODE_ENV === 'production' ? 5 : 50),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Yeu cau gui OTP qua nhieu lan, thu lai sau 15 phut', code: 'RATE_LIMITED' },
});

// Rieng cho dat hang (chong spam tao don / DoS giam kho hang)
const orderLimiter = rateLimit({
  windowMs: num(process.env.ORDER_RATE_LIMIT_WINDOW_MINUTES, 10) * 60 * 1000,
  max: num(process.env.ORDER_RATE_LIMIT_MAX, process.env.NODE_ENV === 'production' ? 5 : 50),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Ban da dat hang qua nhieu lan trong thoi gian ngan. Vui long thu lai sau 10 phut.', code: 'RATE_LIMITED' },
});

module.exports = { generalLimiter, authLimiter, registerLimiter, otpLimiter, orderLimiter };
