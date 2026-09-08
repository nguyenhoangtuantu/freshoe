// server/middleware/optionalAuth.js
// [FIX 3.1] Co token thi verify va gan req.user, khong co thi van cho di tiep.
// Dung cho POST /api/coupons/validate: guest van xem duoc muc giam, user thi check them per-user limit.
const { verifyToken } = require('../utils/jwt');
const prisma = require('../config/db');

module.exports = async (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, name: true, email: true, role: true },
    });
    req.user = user || null;
  } catch (e) {
    req.user = null; // token hong/het han -> coi nhu guest, KHONG tra loi
  }

  next();
};
