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
// [GUEST CHECKOUT] Neu email nay da tung dat hang o dang khach (isGuest=true, password=null),
// "nang cap" luon ban ghi do thanh tai khoan that thay vi bao EMAIL_TAKEN — toan bo don hang
// cu (Order.userId da tro san vao User nay) tu dong hien ra trong lich su mua khong can lam gi them.
//
// [LUU Y BAO MAT] Du an nay khong co xac thuc email (khong gui OTP/magic link). Vi vay ai go dung
// email cua mot khach da tung mua deu "nang cap" duoc va thay lich su mua cua nguoi do — giong het
// gioi han cua route tra cuu don khach (mo ta o orderController). Trien khai that nen them xac thuc
// email (vd gui link xac nhan) truoc khi cho nang cap tai khoan theo cach nay.
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  let user;
  const hashedPassword = await bcrypt.hash(password, 10);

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
  } else if (existing) {
    // Email da la tai khoan that (co mat khau) -> khong cho dang ky de.
    throw ApiError.conflict('Email nay da duoc dang ky', 'EMAIL_TAKEN');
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
