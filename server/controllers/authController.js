// server/controllers/authController.js
// [v3.0 SEC-1/SEC-2] Token CHI nam trong Set-Cookie header, KHONG bao gio tra ve trong body.
const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../utils/jwt');
const { setAuthCookies, clearAuthCookies } = require('../utils/cookies');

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
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) throw ApiError.conflict('Email nay da duoc dang ky', 'EMAIL_TAKEN');

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      phone: phone?.trim() || null,
      role: 'user', // KHONG bao gio lay role tu body — chan leo thang admin
    },
  });

  const token = signToken({ userId: user.id, role: user.role });
  setAuthCookies(res, token);

  res.status(201).json({ user: publicUser(user) });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });

  // Bao loi chung chung cho ca 2 truong hop -> khong lo email nao da ton tai
  if (!user) throw ApiError.unauthorized('Email hoac mat khau khong dung', 'BAD_CREDENTIALS');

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
