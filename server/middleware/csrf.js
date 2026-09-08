// server/middleware/csrf.js
// [v3.2 FIX C] Double-submit cookie pattern.
// Tu dong TAT khi SameSite=Lax (dev / cung domain) vi luc do trinh duyet da chan cross-site rồi.
// Chi BAT khi SameSite=None (FE va BE khac domain) — luc do cookie duoc gui kem moi cross-site request.
const crypto = require('crypto');
const { generateCsrfToken } = require('../utils/cookies');

// So sanh chong timing attack. Do dai khac nhau -> false ngay (timingSafeEqual ném loi neu lech do dai).
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyCsrf(req, res, next) {
  // GET/HEAD/OPTIONS khong thay doi du lieu -> bo qua
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  // Chi bat CSRF check khi SameSite=none (deploy khac domain)
  if (process.env.COOKIE_SAMESITE !== 'none') return next();

  // [GUEST CHECKOUT] CSRF chi co y nghia khi co PHIEN DANG NHAP de bao ve
  // (attacker loi dung cookie auth co san cua nan nhan). Request khong mang cookie
  // 'token' (khach vang lai dat hang, tra cuu don...) khong co gi de bao ve -> bo qua.
  if (!req.cookies?.token) return next();

  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = req.cookies?.csrf_token;

  if (!headerToken || !cookieToken || !safeEqual(headerToken, cookieToken)) {
    return res.status(403).json({ error: 'CSRF token khong hop le', code: 'CSRF_INVALID' });
  }
  next();
}

// Giu lai API cu theo dac ta: verifyCsrf.generateToken()
verifyCsrf.generateToken = generateCsrfToken;

module.exports = verifyCsrf;
