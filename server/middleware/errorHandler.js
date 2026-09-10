// server/middleware/errorHandler.js
// Global error handler — dat CUOI CUNG trong server.js (sau tat ca routes).
const { Prisma } = require('@prisma/client');
const ApiError = require('../utils/ApiError');
const { hasRetryablePgCode } = require('../utils/pgErrors');

// 404 cho route khong ton tai
function notFoundHandler(req, res, next) {
  next(new ApiError(404, `Khong tim thay endpoint ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Loi he thong';
  let code = err.code;

  // --- Loi Prisma ---
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': // unique constraint
        statusCode = 409;
        code = 'DUPLICATE';
        message = `Gia tri da ton tai: ${err.meta?.target || 'truong duy nhat'}`;
        break;
      case 'P2025': // record not found
        statusCode = 404;
        code = 'NOT_FOUND';
        message = 'Khong tim thay du lieu';
        break;
      case 'P2003': // foreign key
        statusCode = 400;
        code = 'FK_CONSTRAINT';
        message = 'Du lieu lien ket khong hop le';
        break;
      case 'P2034': // transaction conflict / deadlock (hay gap voi Serializable)
        statusCode = 409;
        code = 'TX_CONFLICT';
        message = 'He thong dang ban, vui long thu lai';
        break;
      default:
        statusCode = 400;
        code = err.code;
        message = 'Loi truy van du lieu';
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    code = 'PRISMA_VALIDATION';
    message = 'Du lieu gui len khong dung dinh dang';
  } else if (err instanceof Prisma.PrismaClientInitializationError) {
    statusCode = 503;
    code = 'DB_UNAVAILABLE';
    message = 'Khong ket noi duoc database';
  } else if (err instanceof Prisma.PrismaClientUnknownRequestError) {
    // [FIX] Prisma boc mot so loi Postgres (vd deadlock 40P01) thanh loai nay thay vi
    // PrismaClientKnownRequestError. orderController da tu retry cho truong hop nay —
    // toi day nghia la da het luot retry. Van tra ve message rieng thay vi de lo
    // "ConnectorError(...)" tho ra ngoai.
    statusCode = 409;
    code = hasRetryablePgCode(err) ? 'TX_CONFLICT' : 'DB_QUERY_ERROR';
    message = 'He thong dang ban, vui long thu lai';
  }

  // --- Loi JWT ---
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Phien dang nhap khong hop le';
  }

  // --- JSON body hong ---
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'BAD_JSON';
    message = 'Body khong phai JSON hop le';
  }

  // 4xx tu ApiError la luong da luong truoc (vd 401 NO_TOKEN khi khach chua dang nhap goi
  // /auth/me) — in ca stack trace chi lam nhieu log va giong nhu server dang hong.
  const isExpected4xx = statusCode < 500 && err.isOperational;

  // Log day du o server; 5xx luon log, 4xx chi log khi dev
  if (statusCode >= 500 || (process.env.NODE_ENV === 'development' && !isExpected4xx)) {
    console.error(`[${req.method} ${req.originalUrl}]`, err);
  } else if (process.env.NODE_ENV === 'development') {
    console.warn(`[${req.method} ${req.originalUrl}] ${statusCode} ${code || '-'} — ${message}`);
  }

  // Khong lo chi tiet loi he thong ra ngoai o production
  if (statusCode >= 500 && process.env.NODE_ENV === 'production') {
    message = 'Loi he thong, vui long thu lai sau';
  }

  const body = { error: message };
  if (code) body.code = code;
  if (err.details) body.details = err.details;
  if (process.env.NODE_ENV === 'development' && statusCode >= 500) body.stack = err.stack;

  res.status(statusCode).json(body);
}

module.exports = { errorHandler, notFoundHandler };
