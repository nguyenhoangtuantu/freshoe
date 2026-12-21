const test = require('node:test');
const assert = require('node:assert/strict');
const db = { $transaction: callback => callback(db), review: {}, product: {} };
require.cache[require.resolve('../config/db')] = { exports: db };
const admin = require('../controllers/admin/reviewAdminController');
const reviews = require('../controllers/reviewController');

function call(handler, req) {
  return new Promise((resolve, reject) => {
    const res = { json: resolve, status: code => { assert.equal(code, 204); return res; }, end: resolve };
    handler(req, res, reject);
  });
}

test('public review shows the store reply without exposing private fields', async () => {
  const review = { id: 1, rating: 4, user: { name: 'Test', email: 'private' } };
  db.review.update = async ({ where, data }) => {
    assert.equal(where.id, 1);
    Object.assign(review, data);
  };
  await call(admin.reply, { params: { id: 1 }, body: { reply: 'Thanks!' } });
  db.product.findUnique = async () => ({ id: 8 });
  db.review.findMany = async () => [review];
  db.review.groupBy = async () => [{ rating: 4, _count: 1 }];
  db.review.aggregate = async () => ({ _avg: { rating: 4 }, _count: 1 });
  const result = await call(reviews.listByProduct, { params: { productId: 8 }, query: {} });
  assert.equal(result.reviews[0].adminReply, 'Thanks!');
  assert.ok(result.reviews[0].repliedAt instanceof Date);
  assert.deepEqual(result.reviews[0].user, { name: 'Test' });
});

test('deleting reviews refreshes count and rounded rating, including the last review', async () => {
  db.review.delete = async () => ({ productId: 8 });
  db.$queryRaw = async (_, id) => assert.equal(id, 8);
  for (const [average, count, expected] of [[3.666, 3, 3.7], [null, 0, 0]]) {
    db.review.aggregate = async () => ({ _avg: { rating: average }, _count: count });
    let updated;
    db.product.update = async args => { updated = args; };
    await call(admin.remove, { params: { id: 1 } });
    assert.deepEqual(updated, { where: { id: 8 }, data: { rating: expected, reviewCount: count } });
  }
});
