// server/middleware/validate.js
// Gom loi cua express-validator thanh 1 response 422 thong nhat.
const { validationResult } = require('express-validator');

module.exports = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const errors = result.array().map((e) => ({
    field: e.path || e.param,
    message: e.msg,
  }));

  return res.status(422).json({
    error: errors[0].message, // FE hien nhanh loi dau tien
    code: 'VALIDATION_ERROR',
    errors,
  });
};
