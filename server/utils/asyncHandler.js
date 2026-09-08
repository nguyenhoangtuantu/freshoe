// server/utils/asyncHandler.js
// Bat loi cua async controller -> day sang errorHandler (Express 4 khong tu bat promise reject)
module.exports = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};
