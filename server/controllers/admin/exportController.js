const db = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { reportData, invoiceData, localDate } = require('../../reports/data');
const { workbook, pdf } = require('../../reports/files');

function download(res, name, buffer) {
  res.set('Cache-Control', 'private, no-store');
  res.attachment('FreshShoe-' + name);
  res.send(buffer);
}

exports.report = asyncHandler(async (req, res) => {
  const { kind, format } = req.params;
  if (format !== 'xlsx' && !(kind === 'revenue' && format === 'pdf')) {
    throw ApiError.badRequest('Unsupported format', 'INVALID_FORMAT');
  }
  const data = await reportData(db, kind, req.query);
  const file = format === 'pdf' ? await pdf(data) : await workbook(data);
  download(res, kind + '-' + localDate(new Date()) + '.' + format, file);
});

exports.invoice = asyncHandler(async (req, res) => {
  const data = await invoiceData(db, req.params.id);
  download(res, 'invoice-' + req.params.id + '.pdf', await pdf(data));
});
