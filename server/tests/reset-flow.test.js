const test = require('node:test');
const assert = require('node:assert/strict');
const prisma = { emailOtp: {}, user: {} };
require.cache[require.resolve('../config/db')] = { exports: prisma };
const { hashOtp } = require('../utils/otp');
const { verifyResetOtp, resetPassword } = require('../controllers/authController');

function submit(handler, body) {
  return new Promise((resolve, reject) => {
    handler({ body }, { set() {}, json: resolve }, reject);
  });
}

test('reset requires a verified, unexpired, single-use token for this email', async () => {
  const email = 'reset@example.org';
  const otp = '123456';
  const row = { id: 1, attempts: 0, otpHash: hashOtp(otp), expiresAt: new Date(Date.now() + 60000) };
  let changes = 0;
  prisma.emailOtp.findUnique = async () => ({ ...row });
  prisma.emailOtp.update = async () => { row.attempts++; };
  prisma.emailOtp.updateMany = async ({ where, data }) => {
    if (row.otpHash !== where.otpHash) return { count: 0 };
    Object.assign(row, data);
    return { count: 1 };
  };
  prisma.user.findUnique = async () => ({ id: 1 });
  prisma.$transaction = async (run) => run({
    emailOtp: {
      async deleteMany({ where }) {
        if (where.email !== email || where.purpose !== 'reset_password' ||
            where.otpHash !== row.otpHash || row.expiresAt <= where.expiresAt.gt) return { count: 0 };
        row.otpHash = null;
        return { count: 1 };
      },
    },
    user: { async update() { changes++; } },
  });

  const reset = (resetToken, address = email) =>
    submit(resetPassword, { email: address, resetToken, newPassword: 'new-password' });
  const invalid = { code: 'INVALID_RESET_TOKEN' };
  await assert.rejects(reset(otp), invalid);
  await assert.rejects(submit(verifyResetOtp, { email, otp: '000000' }), { code: 'INVALID_OTP' });
  const { resetToken } = await submit(verifyResetOtp, { email, otp });
  assert.match(resetToken, /^[a-f0-9]{64}$/);
  await assert.rejects(submit(verifyResetOtp, { email, otp }), { code: 'NO_OTP' });
  await assert.rejects(reset(resetToken, 'other@example.org'), invalid);
  const expiry = row.expiresAt;
  row.expiresAt = new Date(0);
  await assert.rejects(reset(resetToken), invalid);
  row.expiresAt = expiry;
  assert.equal(changes, 0);
  await reset(resetToken);
  await assert.rejects(reset(resetToken), invalid);
  assert.equal(changes, 1);
});
