const test = require('node:test');
const assert = require('node:assert/strict');
const orders = require('../routes/orderRoutes');

for (const url of ['/', '/guest']) {
  test(`POST /api/orders${url} requires login before validating the cart`, async () => {
    const error = await new Promise((resolve) => {
      orders({ method: 'POST', url, headers: {}, body: {} }, {}, resolve);
    });
    assert.equal(error?.statusCode, 401);
    assert.equal(error?.code, 'NO_TOKEN');
  });
}
