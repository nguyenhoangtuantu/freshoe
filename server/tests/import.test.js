const test = require('node:test');
const assert = require('node:assert/strict');
const Excel = require('exceljs');
const writes = [];
const db = {
  category: { findMany: async () => [{ id: 3, name: 'Runners' }] },
  product: {
    findMany: async () => [{ title: 'Existing', handle: 'existing' }],
    createManyAndReturn: async ({ data }) => {
      writes.push(data);
      return data.map((p, i) => ({ id: 7 + i, handle: p.handle })).reverse();
    },
  },
  productVariant: { createMany: async ({ data }) => writes.push(data) },
  productImage: { createMany: async ({ data }) => writes.push(data) },
  $transaction: async callback => callback(db),
};
require.cache[require.resolve('../config/db')] = { exports: db };
const { template, importProducts } = require('../controllers/admin/importController');
function run(action, body) {
  return new Promise((resolve, reject) => {
    const res = { attachment: () => res, status: () => res, send: resolve, json: resolve };
    (action === 'template' ? template : importProducts)({ params: { action }, body }, res, reject);
  });
}

test('template, validation, preview and atomic import', async () => {
  const book = new Excel.Workbook();
  await book.xlsx.load(await run('template'));
  const sheet = book.getWorksheet('Products');
  const submit = async action => run(action, await book.xlsx.writeBuffer());
  await assert.rejects(submit('preview'), /Fill in/);
  const first = ['Đỏ Runner', 105, 20, 'mens', 'Runners', '8,9', 5, 'https://example.org/a.jpg|https://example.org/b.jpg'];
  sheet.addRow(first);
  sheet.addRow(['Blue', 100, 0.15, '', '', '10', 4]);
  sheet.getCell('C3').numFmt = '0%';
  const { rows } = await submit('preview');
  assert.equal(rows[0].price, 84);
  assert.equal(rows[0].stock, 10);
  assert.equal(rows[1].price, 85);
  assert.equal(writes.length, 0);
  assert.equal((await submit('confirm')).created, 2);
  assert.equal(writes[0][0].categoryId, 3);
  assert.deepEqual(writes[1].map(v => v.productId), [7, 7, 8]);
  assert.deepEqual(writes[2].map(i => i.position), [1, 2]);
  sheet.addRow(first);
  sheet.addRow(['Existing', 10, '', '', '', '8', 3]);
  sheet.addRow(['Bad', 10, 200, '', '', '8', 3]);
  const failed = await submit('confirm');
  assert.deepEqual(failed.rows.filter(r => r.error).map(r => r.line), [4, 5, 6]);
  assert.equal(writes.length, 3);
});
