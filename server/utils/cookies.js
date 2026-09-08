// server/utils/cookies.js
// [v3.1 FIX B + G] Cookie options doc tu env — DUNG CHUNG cho ca set va clear.
// clearCookie chi xoa duoc cookie khi options (path/domain/secure/sameSite/httpOnly) khop voi luc set.
const crypto = require('crypto');

const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 ngay

function baseOptions() {
  return {
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: process.env.COOKIE_SAMESITE || 'lax',
    path: '/',
  };
}

// Cookie chua JWT — httpOnly, JS KHONG doc duoc
function tokenCookieOptions() {
  return { ...baseOptions(), httpOnly: true, maxAge: MAX_AGE };
}

// [v3.2 FIX C] Cookie CSRF — httpOnly: false vi JS PHAI doc duoc de gan vao header
function csrfCookieOptions() {
  return { ...baseOptions(), httpOnly: false, maxAge: MAX_AGE };
}

function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

// Set ca 2 cookie sau khi login/register thanh cong
function setAuthCookies(res, token) {
  res.cookie('token', token, tokenCookieOptions());
  res.cookie('csrf_token', generateCsrfToken(), csrfCookieOptions());
}

// [v3.1 FIX G] Clear phai truyen du options (tru maxAge) de trinh duyet chiu xoa
function clearAuthCookies(res) {
  const { maxAge: _t, ...tokenClear } = tokenCookieOptions();
  const { maxAge: _c, ...csrfClear } = csrfCookieOptions();
  res.clearCookie('token', tokenClear);
  res.clearCookie('csrf_token', csrfClear);
}

module.exports = {
  MAX_AGE,
  tokenCookieOptions,
  csrfCookieOptions,
  generateCsrfToken,
  setAuthCookies,
  clearAuthCookies,
};
