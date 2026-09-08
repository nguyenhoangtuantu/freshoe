// server/middleware/admin.js
// Phai dat SAU middleware auth trong chuoi router.
const ApiError = require('../utils/ApiError');

module.exports = (req, res, next) => {
  if (!req.user) return next(ApiError.unauthorized('Ban chua dang nhap', 'NO_TOKEN'));
  if (req.user.role !== 'admin') {
    return next(ApiError.forbidden('Chi admin moi truy cap duoc', 'NOT_ADMIN'));
  }
  next();
};
