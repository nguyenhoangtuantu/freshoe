const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const { reportData, invoiceData } = require('../reports/data');
const { workbook, pdf } = require('../reports/files');

const order = {
  orderNumber: 'FS-2026-1250', createdAt: new Date('2026-02-28T17:00:00Z'),
  shippingAddress: JSON.stringify({ name: 'Nguyễn Thị Ánh', street: '12 Đường Lê Lợi', city: 'Hồ Chí Minh' }),
  status: 'confirmed', paymentMethod: 'cod', subtotal: 210, discount: 42, shippingFee: 5, total: 173,
  items: [{ productTitle: "Men’s Tree Runner NZ – Medium Grey (Blizzard Sole)", price: 105, quantity: 2, size: '8.5' }],
  user: { name: 'Nguyễn Thị Ánh' },
};
async function read(data) {
  const book = new Excel.Workbook();
  await book.xlsx.load(await workbook(data));
  return book.worksheets[0];
}

test('revenue uses inclusive Vietnam dates and excludes cancellations', async () => {
  const db = { order: { findMany: async ({ where }) => {
    assert.deepEqual(where.status.in, ['pending', 'confirmed', 'shipping', 'delivered']);
    assert.equal(where.createdAt.gte.toISOString(), '2026-02-28T17:00:00.000Z');
    assert.equal(where.createdAt.lt.toISOString(), '2026-03-01T17:00:00.000Z');
    return [order, order];
  } } };
  const r = await reportData(db, 'revenue', { group: 'day', from: '2026-03-01', to: '2026-03-01' });
  const sheet = await read(r);
  assert.equal(sheet.getCell('A4').value, '2026-03-01');
  assert.equal(sheet.getCell('F5').result, 346);
  await assert.rejects(reportData(db, 'revenue', { from: '2026-02-30' }), { code: 'INVALID_REPORT' });
  await assert.rejects(reportData(db, 'orders', { from: '2026-02-20', to: '2026-02-01' }), { code: 'INVALID_REPORT' });
});

test('products and variants export all matches, numeric prices and literal titles', async () => {
  const db = { product: { findMany: async ({ where, take }) => {
    assert.equal(take, undefined);
    assert.equal(where.title.contains, 'Demo');
    return Array.from({ length: 221 }, (_, id) => ({ id, title: '=Demo', price: 80, compareAtPrice: 100,
      variants: [{ size: '8', stock: 2 }, { size: '9', stock: 10 }] }));
  } } };
  const products = await read(await reportData(db, 'products', { q: 'Demo' }));
  assert.equal(products.rowCount, 224);
  assert.equal(products.getCell('B4').value, '=Demo');
  assert.equal(products.getCell('H4').value, 12);
  const stock = await read(await reportData(db, 'inventory', { q: 'Demo' }));
  assert.equal(stock.rowCount, 445);
  assert.equal(stock.getCell('E4').fill.fgColor.argb, 'FFFFDAD4');
});

test('order filters, category counts and PDF files', async () => {
  const db = { order: { findUnique: async () => order, findMany: async ({ where }) => {
    if (typeof where.status === 'string') assert.equal(where.status, 'confirmed');
    return [order];
  } }, category: { findMany: async () => [{ id: 1, name: 'Runners', slug: 'runners', _count: { products: 8 } }] } };
  assert.equal((await read(await reportData(db, 'orders', { status: 'confirmed' }))).getCell('C4').value, order.user.name);
  assert.equal((await read(await reportData(db, 'categories', {}))).getCell('D4').value, 8);
  const invoice = await invoiceData(db, 1);
  assert.equal(invoice.rows[0][4], 210);
  assert.equal(invoice.summary.at(-1)[1], 173);
  for (const data of [invoice, await reportData(db, 'revenue', {})]) {
    const file = await pdf(data);
    assert.equal(file.subarray(0, 4).toString(), '%PDF');
  }
});
