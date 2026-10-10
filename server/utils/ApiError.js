// server/utils/ApiError.js
// Loi co chu dich — errorHandler doc statusCode + message tu day.
class ApiError extends Error {
  constructor(statusCode, message, code = undefined, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code; // ma loi cho FE xu ly (vd: OUT_OF_STOCK)
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(msg, code, details) { return new ApiError(400, msg, code, details); }
  static unauthorized(msg = 'Ban chua dang nhap', code, details) { return new ApiError(401, msg, code, details); }
  static forbidden(msg = 'Khong co quyen truy cap', code, details) { return new ApiError(403, msg, code, details); }
  static notFound(msg = 'Khong tim thay', code, details) { return new ApiError(404, msg, code, details); }
  static conflict(msg, code, details) { return new ApiError(409, msg, code, details); }
}

module.exports = ApiError;
