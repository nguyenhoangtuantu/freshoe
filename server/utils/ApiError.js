// server/utils/ApiError.js
// Loi co chu dich — errorHandler doc statusCode + message tu day.
class ApiError extends Error {
  constructor(statusCode, message, code = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code; // ma loi cho FE xu ly (vd: OUT_OF_STOCK)
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(msg, code) { return new ApiError(400, msg, code); }
  static unauthorized(msg = 'Ban chua dang nhap', code) { return new ApiError(401, msg, code); }
  static forbidden(msg = 'Khong co quyen truy cap', code) { return new ApiError(403, msg, code); }
  static notFound(msg = 'Khong tim thay', code) { return new ApiError(404, msg, code); }
  static conflict(msg, code) { return new ApiError(409, msg, code); }
}

module.exports = ApiError;
