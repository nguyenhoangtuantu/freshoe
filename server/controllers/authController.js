// server/controllers/authController.js
// [v3.0 SEC-1/SEC-2] Token CHI nam trong Set-Cookie header, KHONG bao gio tra ve trong body.
const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../utils/jwt');
const { setAuthCookies, clearAuthCookies } = require('../utils/cookies');
const otpService = require('../utils/otp');

// address luu duoi dang JSON string trong DB -> parse an toan khi tra ve
function parseAddress(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw; // du lieu cu dang text thuan
  }
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    role: user.role,
    address: parseAddress(user.address),
    createdAt: user.createdAt,
  };
}

// POST /api/auth/register
// [SECURITY FIX: GUEST ACCOUNT TAKEOVER]
// Neu email nay da tung dat hang o dang khach (isGuest=true, password=null),
// BAT BUOC phai xac minh ma OTP duoc gui toi email truoc khi cho phep dat mat khau va nang cap tai khoan.
// Neu khong co OTP hop le, tu choi voi code 'OTP_REQUIRED' va tu dong gui ma OTP ve hom thu cho khach.
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, otp } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  let user;
  const hashedPassword = await bcrypt.hash(password, 10);

  if (existing && !existing.isGuest) {
    // Email da la tai khoan that (co mat khau) -> khong cho dang ky de.
    throw ApiError.conflict('Email nay da duoc dang ky', 'EMAIL_TAKEN');
  }

  // [SECURITY] BAT BUOC XAC MINH OTP EMAIL CHO MOI TAI KHOAN DANG KY
  if (!otp) {
    let otpResult = null;
    try {
      otpResult = await otpService.generateAndSaveOtp(normalizedEmail, 'registration');
    } catch (err) {
      if (err.code === 'OTP_COOLDOWN') {
        throw ApiError.forbidden(
          'Ma OTP da duoc gui toi email cua ban gan day. Vui long kiem tra hop thu va nhap ma OTP.',
          'OTP_REQUIRED',
          { requireOtp: true }
        );
      }
      throw err;
    }

    throw ApiError.forbidden(
      'Ma OTP xac minh da duoc gui toi email cua ban. Vui long kiem tra hop thu va nhap ma OTP de kich hoat tai khoan.',
      'OTP_REQUIRED',
      {
        requireOtp: true,
        expiresInSeconds: otpResult?.expiresInSeconds,
      }
    );
  }

  // Co OTP gui len -> Tien hanh xac minh
  const verification = await otpService.verifyOtp(normalizedEmail, otp, 'registration');
  if (!verification.valid) {
    throw ApiError.badRequest(verification.message, verification.code);
  }

  if (existing && existing.isGuest && existing.password === null) {
    // Nang cap tai khoan khach -> tai khoan that. Giu nguyen id (va moi Order/Review gan voi id do).
    user = await prisma.user.update({
      where: { id: existing.id },
      data: {
        name: name.trim(),
        password: hashedPassword,
        phone: phone?.trim() || existing.phone,
        isGuest: false,
      },
    });
  } else {
    user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        phone: phone?.trim() || null,
        role: 'user', // KHONG bao gio lay role tu body — chan leo thang admin
      },
    });
  }

  const token = signToken({ userId: user.id, role: user.role });
  setAuthCookies(res, token);

  res.status(201).json({ user: publicUser(user) });
});

// POST /api/auth/send-otp
exports.sendOtp = asyncHandler(async (req, res) => {
  const { email, purpose = 'guest_upgrade' } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  // Kiem tra email neu la guest_upgrade
  if (purpose === 'guest_upgrade') {
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing && !existing.isGuest) {
      throw ApiError.conflict('Email nay da co tai khoan that. Vui long dang nhap.', 'EMAIL_TAKEN');
    }
  }

  const result = await otpService.generateAndSaveOtp(normalizedEmail, purpose);
  res.json({
    message: 'Ma OTP da duoc gui toi email cua ban',
    ...result,
  });
});

// POST /api/auth/forgot-password
// [SECURITY: ANTI-ENUMERATION & RATE LIMITED]
exports.forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  // Neu khong tim thay user -> tra ve generic response (Anti-enumeration) de khong lo thong tin
  if (!user) {
    return res.json({
      status: 'ok',
      message: 'Neu email ton tai tren he thong, ma OTP da duoc gui toi hom thu cua ban.',
      details: { expiresInMinutes: 10 },
    });
  }

  // Neu la tai khoan khach chua co password
  if (user.isGuest && !user.password) {
    throw ApiError.badRequest(
      'Email nay da tung mua hang dang khach vang lai va chua co mat khau. Vui long sang trang Dang ky de thiet lap tai khoan.',
      'GUEST_ACCOUNT'
    );
  }

  await otpService.generateAndSaveOtp(normalizedEmail, 'reset_password');

  res.json({
    status: 'ok',
    message: 'Ma OTP dat lai mat khau da duoc gui toi email cua ban',
    details: {
      expiresInMinutes: 10,
    },
  });
});

exports.verifyResetOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  const result = await otpService.verifyOtp(email, otp, 'reset_password');
  if (!result.valid) throw ApiError.badRequest(result.message, result.code);
  res.set('Cache-Control', 'no-store');
  res.json({ resetToken: result.resetToken });
});

// POST /api/auth/reset-password
exports.resetPassword = asyncHandler(async (req, res) => {
  const { email, resetToken, newPassword } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user || (user.isGuest && !user.password)) {
    throw ApiError.badRequest('Yeu cau dat lai mat khau khong hop le', 'INVALID_REQUEST');
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.emailOtp.deleteMany({
      where: {
        email: normalizedEmail,
        purpose: 'reset_password',
        otpHash: 'reset:' + otpService.hashOtp(resetToken),
        expiresAt: { gt: new Date() },
      },
    });
    if (!count) {
      throw ApiError.badRequest('Phien dat lai mat khau khong hop le hoac da het han.', 'INVALID_RESET_TOKEN');
    }
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await tx.user.update({ where: { id: user.id }, data: { password: hashedPassword } });
  });

  res.json({
    status: 'ok',
    message: 'Dat lai mat khau thanh cong. Vui long dang nhap bang mat khau moi.',
  });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });

  // Bao loi chung chung cho ca 3 truong hop (khong ton tai / la tai khoan khach chua co
  // mat khau / sai mat khau) -> khong lo email nao da ton tai hay da tung mua hang chua
  if (!user || !user.password) {
    throw ApiError.unauthorized('Email hoac mat khau khong dung', 'BAD_CREDENTIALS');
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) throw ApiError.unauthorized('Email hoac mat khau khong dung', 'BAD_CREDENTIALS');

  const token = signToken({ userId: user.id, role: user.role });
  setAuthCookies(res, token);

  res.json({ user: publicUser(user) });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) throw ApiError.unauthorized('Tai khoan khong ton tai', 'USER_NOT_FOUND');
  res.json(publicUser(user));
});

// POST /api/auth/logout
exports.logout = asyncHandler(async (req, res) => {
  clearAuthCookies(res);
  res.json({ message: 'Da dang xuat' });
});

// PUT /api/auth/profile
exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, address } = req.body;

  const data = {};
  if (name !== undefined) data.name = name.trim();
  if (phone !== undefined) data.phone = phone?.trim() || null;
  if (address !== undefined) {
    data.address = address === null ? null : JSON.stringify(address);
  }

  if (Object.keys(data).length === 0) {
    throw ApiError.badRequest('Khong co truong nao de cap nhat', 'NOTHING_TO_UPDATE');
  }

  const user = await prisma.user.update({ where: { id: req.user.id }, data });
  res.json(publicUser(user));
});

exports.publicUser = publicUser;
