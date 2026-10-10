// server/utils/captcha.js
// Ho tro xac thuc Bot / DDoS qua Cloudflare Turnstile hoac Google reCAPTCHA
const ApiError = require('./ApiError');

async function verifyCaptcha(token, clientIp) {
  const turnstileSecret = process.env.CF_TURNSTILE_SECRET_KEY;
  const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY;

  // Neu khong cau hinh Secret Key trong env (dev/test) thi bo qua
  if (!turnstileSecret && !recaptchaSecret) {
    return true;
  }

  // Token danh cho automated test
  if (process.env.NODE_ENV === 'test' && token === 'test-captcha-token') {
    return true;
  }

  if (!token) {
    throw ApiError.badRequest('Vui long xac minh ma CAPTCHA truoc khi dat hang', 'CAPTCHA_REQUIRED');
  }

  if (turnstileSecret) {
    try {
      const form = new URLSearchParams();
      form.append('secret', turnstileSecret);
      form.append('response', token);
      if (clientIp) form.append('remoteip', clientIp);

      const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const data = await res.json();
      if (!data.success) {
        throw ApiError.badRequest('Xac thuc Cloudflare Turnstile khong hop le', 'INVALID_CAPTCHA');
      }
      return true;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw ApiError.badRequest('Khong the xac minh Cloudflare Turnstile', 'CAPTCHA_FAILED');
    }
  }

  if (recaptchaSecret) {
    try {
      const form = new URLSearchParams();
      form.append('secret', recaptchaSecret);
      form.append('response', token);
      if (clientIp) form.append('remoteip', clientIp);

      const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      const data = await res.json();
      if (!data.success) {
        throw ApiError.badRequest('Xac thuc Google reCAPTCHA khong hop le', 'INVALID_CAPTCHA');
      }
      return true;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw ApiError.badRequest('Khong the xac minh Google reCAPTCHA', 'CAPTCHA_FAILED');
    }
  }

  return true;
}

module.exports = { verifyCaptcha };
