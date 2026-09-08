// server/middleware/auth.js
// [v3.0 SEC-1] Doc JWT tu httpOnly COOKIE (khong phai header Authorization).
// FE khong the doc token bang JS -> XSS khong doc trom duoc.
const { verifyToken } = require('../utils/jwt');
const prisma = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

module.exports = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) throw ApiError.unauthorized('Ban chua dang nhap', 'NO_TOKEN');

  let payload;
  try {
    payload = verifyToken(token);
  } catch (e) {
    throw ApiError.unauthorized('Phien dang nhap het han, vui long dang nhap lai', 'INVALID_TOKEN');
  }

  // Doc lai user tu DB moi request: role bi doi / user bi xoa se co hieu luc ngay,
  // khong phai cho token 7 ngay het han.
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!user) throw ApiError.unauthorized('Tai khoan khong ton tai', 'USER_NOT_FOUND');

  req.user = user;
  next();
});
