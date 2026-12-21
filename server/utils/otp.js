// server/utils/otp.js
// Quan ly ma xac thuc OTP (One-Time Password) chong Guest Account Takeover
const crypto = require('crypto');
const prisma = require('../config/db');
const ApiError = require('./ApiError');
const { sendOtpEmail, sendMagicLinkEmail } = require('./email');

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 phut
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 giay
const MAX_ATTEMPTS = 5; // Toi da 5 lan thu sai

function hashOtp(otp) {
  const secret = process.env.JWT_SECRET || 'freshoe-secret-otp-salt';
  return crypto.createHmac('sha256', secret).update(String(otp)).digest('hex');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Sinh va luu ma OTP vao co so du lieu
 */
async function generateAndSaveOtp(email, purpose = 'guest_upgrade') {
  const normalizedEmail = String(email).toLowerCase().trim();

  // Kiem tra cooldown gui lai
  const existing = await prisma.emailOtp.findUnique({
    where: { email_purpose: { email: normalizedEmail, purpose } },
  });

  const now = new Date();
  if (existing) {
    const elapsed = now.getTime() - new Date(existing.updatedAt).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      throw ApiError.badRequest(
        `Vui long doi ${waitSec} giay truoc khi yeu cau ma OTP moi`,
        'OTP_COOLDOWN'
      );
    }
  }

  // Sinh 6 chu so ngau nhien bang crypto
  const otp = crypto.randomInt(100000, 1000000).toString();
  const otpHash = hashOtp(otp);
  const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

  await prisma.emailOtp.upsert({
    where: { email_purpose: { email: normalizedEmail, purpose } },
    update: {
      otpHash,
      attempts: 0,
      expiresAt,
      updatedAt: now,
    },
    create: {
      email: normalizedEmail,
      otpHash,
      purpose,
      attempts: 0,
      expiresAt,
    },
  });

  // Gui email thuc te qua Nodemailer (async khong can block luong request)
  sendOtpEmail(normalizedEmail, otp, purpose).catch((err) => {
    console.error('[OTP EMAIL SEND ERROR]', err.message);
  });

  return {
    success: true,
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
  };
}

/**
 * Xac minh ma OTP
 */
async function verifyOtp(email, otp, purpose = 'registration') {
  const normalizedEmail = String(email).toLowerCase().trim();
  let record = await prisma.emailOtp.findUnique({
    where: { email_purpose: { email: normalizedEmail, purpose } },
  });

  if (!record && purpose === 'registration') {
    record = await prisma.emailOtp.findUnique({
      where: { email_purpose: { email: normalizedEmail, purpose: 'guest_upgrade' } },
    });
  }
  if (!record && purpose === 'guest_upgrade') {
    record = await prisma.emailOtp.findUnique({
      where: { email_purpose: { email: normalizedEmail, purpose: 'registration' } },
    });
  }

  if (!record || record.otpHash.startsWith("reset:")) {
    return {
      valid: false,
      code: 'NO_OTP',
      message: 'Chua co ma OTP nao duoc tao cho email nay hoac ma da duoc su dung.',
    };
  }

  const now = new Date();
  if (new Date(record.expiresAt) < now) {
    await prisma.emailOtp.delete({
      where: { id: record.id, otpHash: record.otpHash },
    }).catch(() => {});
    return {
      valid: false,
      code: 'EXPIRED_OTP',
      message: 'Ma OTP da het han. Vui long yeu cau ma moi.',
    };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    await prisma.emailOtp.delete({
      where: { id: record.id, otpHash: record.otpHash },
    }).catch(() => {});
    return {
      valid: false,
      code: 'OTP_MAX_ATTEMPTS',
      message: 'Ban da nhap sai qua 5 lan. Ma OTP da bi huy, vui long yeu cau ma moi.',
    };
  }

  const inputHash = hashOtp(otp);
  const isMatch = safeEqual(inputHash, record.otpHash);

  if (!isMatch) {
    const remaining = MAX_ATTEMPTS - (record.attempts + 1);
    await prisma.emailOtp.update({
      where: { id: record.id, otpHash: record.otpHash },
      data: { attempts: { increment: 1 } },
    });
    return {
      valid: false,
      code: 'INVALID_OTP',
      message: remaining > 0
        ? `Ma OTP khong dung. Ban con ${remaining} lan thu.`
        : 'Ma OTP khong dung va da bi khoa.',
    };
  }

  if (purpose === 'reset_password') {
    // Replace the OTP atomically. A resend overwrites this same row.
    const resetToken = crypto.randomBytes(32).toString('hex');
    const { count } = await prisma.emailOtp.updateMany({
      where: {
        id: record.id, otpHash: record.otpHash,
        expiresAt: { gt: new Date() }, attempts: { lt: MAX_ATTEMPTS },
      },
      data: {
        otpHash: 'reset:' + hashOtp(resetToken),
        expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
      },
    });
    if (!count) return { valid: false, code: 'INVALID_OTP', message: 'Ma OTP khong con hop le.' };
    return { valid: true, resetToken };
  }

  // OTP hop le -> XOA NGAY de chong Replay Attack (su dung lai ma cu)
  await prisma.emailOtp.delete({
    where: { id: record.id },
  }).catch(() => {});

  return { valid: true };
}

const MAGIC_LINK_EXPIRY_MS = 15 * 60 * 1000; // 15 phut

/**
 * Sinh va luu token Magic Link tra cuu don hang, gui email cho khach
 */
async function generateAndSaveMagicLink(email, clientUrl = 'http://localhost:3000') {
  const normalizedEmail = String(email).toLowerCase().trim();
  const purpose = 'magic_lookup';

  // Kiem tra cooldown gui lai (60 giay)
  const existing = await prisma.emailOtp.findUnique({
    where: { email_purpose: { email: normalizedEmail, purpose } },
  });

  const now = new Date();
  if (existing) {
    const elapsed = now.getTime() - new Date(existing.updatedAt).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      throw ApiError.badRequest(
        `Vui long doi ${waitSec} giay truoc khi yeu cau lien ket moi`,
        'OTP_COOLDOWN'
      );
    }
  }

  // Sinh token ngau nhien 32 bytes (64 hex characters)
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOtp(token);
  const expiresAt = new Date(now.getTime() + MAGIC_LINK_EXPIRY_MS);

  await prisma.emailOtp.upsert({
    where: { email_purpose: { email: normalizedEmail, purpose } },
    update: {
      otpHash: tokenHash,
      attempts: 0,
      expiresAt,
      updatedAt: now,
    },
    create: {
      email: normalizedEmail,
      otpHash: tokenHash,
      purpose,
      attempts: 0,
      expiresAt,
    },
  });

  const magicLink = `${String(clientUrl).replace(/\/+$/, '')}/orders/guest-track?token=${token}`;

  // Gui email thuc te qua Nodemailer
  sendMagicLinkEmail(normalizedEmail, magicLink).catch((err) => {
    console.error(`[MAGIC LINK EMAIL FAILED] Khong gui duoc email toi ${normalizedEmail}:`, err.message);
  });

  return {
    expiresInSeconds: Math.floor(MAGIC_LINK_EXPIRY_MS / 1000),
  };
}

/**
 * Xac thuc token Magic Link
 */
async function verifyMagicLink(token) {
  if (!token || typeof token !== 'string') {
    return { valid: false, code: 'INVALID_TOKEN', message: 'Thieu token hoac token khong hop le' };
  }

  const tokenHash = hashOtp(token.trim());
  const purpose = 'magic_lookup';

  const record = await prisma.emailOtp.findFirst({
    where: {
      otpHash: tokenHash,
      purpose,
    },
  });

  if (!record) {
    return {
      valid: false,
      code: 'INVALID_OR_EXPIRED_TOKEN',
      message: 'Lien ket tra cuu khong hop le hoac da het han.',
    };
  }

  if (new Date() > record.expiresAt) {
    return {
      valid: false,
      code: 'TOKEN_EXPIRED',
      message: 'Lien ket tra cuu da het han. Vui long yeu cau lien ket moi.',
    };
  }

  return {
    valid: true,
    email: record.email,
  };
}

module.exports = {
  hashOtp,
  generateAndSaveOtp,
  verifyOtp,
  generateAndSaveMagicLink,
  verifyMagicLink,
  OTP_EXPIRY_MS,
  MAGIC_LINK_EXPIRY_MS,
  RESEND_COOLDOWN_MS,
  MAX_ATTEMPTS,
};
