// server/server.js — Entry point
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');

const prisma = require('./config/db');
const { generalLimiter, authLimiter, registerLimiter } = require('./middleware/rateLimiter');
const verifyCsrf = require('./middleware/csrf');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const couponRoutes = require('./routes/couponRoutes');
const adminRoutes = require('./routes/adminRoutes');

// ============================================================
// Kiem tra config truoc khi khoi dong — that bai som con hon
// chay duoc roi moi loi giua chung o production
// ============================================================
function validateEnv() {
  const errors = [];

  if (!process.env.DATABASE_URL) errors.push('Thieu DATABASE_URL');
  if (!process.env.JWT_SECRET) {
    errors.push('Thieu JWT_SECRET');
  } else if (process.env.JWT_SECRET.length < 32) {
    errors.push('JWT_SECRET phai dai it nhat 32 ky tu');
  } else if (process.env.JWT_SECRET.includes('change-this')) {
    errors.push('JWT_SECRET van dang la gia tri mac dinh — hay doi trong .env');
  }

  // [v3.2] SameSite=None bat buoc di kem Secure=true (yeu cau cua Chrome 80+)
  if (process.env.COOKIE_SAMESITE === 'none' && process.env.COOKIE_SECURE !== 'true') {
    errors.push('COOKIE_SAMESITE=none bat buoc phai di kem COOKIE_SECURE=true');
  }

  if (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'true') {
    console.warn('[CANH BAO] Production nen dat COOKIE_SECURE=true (chi gui cookie qua HTTPS)');
  }

  if (errors.length) {
    console.error('Config khong hop le:');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
}

validateEnv();

const app = express();

// Security headers (Helmet chong Clickjacking, MIME-sniffing, XSS...)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// [v3.1 FIX H] BAT BUOC khi deploy sau reverse proxy (Nginx/Render/Railway...)
// Khong co dong nay thi rate-limit se dem nham IP cua proxy cho moi nguoi dung.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// ---------- CORS ----------
// credentials: true de trinh duyet gui kem httpOnly cookie.
// Voi credentials, origin KHONG duoc la '*' — phai liet ke cu the.
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Khong co origin = request tu Postman/curl/server-to-server -> cho qua
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      const err = new Error('Origin khong duoc phep boi CORS: ' + origin);
      err.statusCode = 403; // khong phai loi he thong -> tra 403 thay vi 500
      err.code = 'CORS_BLOCKED';
      return callback(err);
    },
    credentials: true,
    exposedHeaders: ['X-CSRF-Token'],
  })
);

// ---------- Rate limiting ----------
app.use('/api', generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', registerLimiter);

// ---------- Health check & Root ----------
app.get('/', (req, res) => {
  res.json({
    name: 'Freshoe Backend API',
    status: 'online',
    health: '/api/health',
    time: new Date().toISOString(),
  });
});

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', db: 'connected', time: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
});

// ---------- Routes ----------
// auth KHONG qua verifyCsrf toan bo vi login/register/send-otp la noi CAP token moi hoac public.
// Route GHI du lieu nhay cam cua auth (PUT /api/auth/profile) da duoc bao ve boi verifyCsrf rieng trong authRoutes.js.
app.use('/api/auth', authRoutes);

// Route chi doc
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/coupons', couponRoutes); // validate chi doc, khong doi du lieu

// Route GHI du lieu -> can CSRF khi SameSite=None (verifyCsrf tu bo qua khi SameSite=lax)
app.use('/api/cart', verifyCsrf, cartRoutes); // cart + merge deu o day
app.use('/api/orders', verifyCsrf, orderRoutes);
app.use('/api/reviews', verifyCsrf, reviewRoutes);
app.use('/api/admin', verifyCsrf, adminRoutes);

// ---------- Error handling (phai dat CUOI CUNG) ----------
app.use(notFoundHandler);
app.use(errorHandler);

// ---------- Khoi dong ----------
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log('API chay tai http://localhost:' + PORT);
  console.log('  NODE_ENV        : ' + (process.env.NODE_ENV || 'development'));
  console.log('  CORS origin     : ' + allowedOrigins.join(', '));
  console.log('  Cookie SameSite : ' + (process.env.COOKIE_SAMESITE || 'lax') + ', Secure=' + (process.env.COOKIE_SECURE === 'true'));
  console.log('  CSRF check      : ' + (process.env.COOKIE_SAMESITE === 'none' ? 'BAT' : 'TAT (SameSite bao ve roi)'));
});

// Dong ket noi DB gon gang khi tat server (tranh treo connection tren Supabase)
async function shutdown(signal) {
  console.log('\n' + signal + ' — dang tat server...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref(); // ep tat neu qua 10s
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = app;
