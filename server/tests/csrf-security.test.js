// tests/csrf-security.test.js — TDD Verification for CSRF Protection on PUT /api/auth/profile
process.env.PORT = '5092';
process.env.TEST_BASE = 'http://127.0.0.1:5092';
process.env.COOKIE_SAMESITE = 'none'; // Bat che do SameSite=none de kiem tra CSRF validation
process.env.COOKIE_SECURE = 'true';   // Chrome & Express yeu cau SameSite=none phai co Secure=true

const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const uniq = Date.now();
const testEmail = `csrf_user_${uniq}@test.com`;
const testPassword = 'Password123!';
let testUserId = null;

async function run() {
  section('1. Chuan bi tai khoan nguoi dung hop le');
  const hashedPassword = await bcrypt.hash(testPassword, 10);
  const user = await prisma.user.create({
    data: {
      name: 'Nguyen Van Test',
      email: testEmail,
      phone: '0901234567',
      password: hashedPassword,
      isGuest: false,
      role: 'user',
    },
  });
  testUserId = user.id;
  check('Tao user thanh cong trong DB', !!user.id);

  section('2. Kiem tra request khong co xac thuc (Unauthenticated)');
  const guest = new Client('unauth');
  const unauthRes = await guest.put('/api/auth/profile', { name: 'Ten Hack' });
  check('Request chua dang nhap phai tra ve 401 Unauthorized', unauthRes.status === 401, unauthRes.data);

  section('3. Dang nhap lay session cookie va csrf_token');
  const userClient = new Client('victim');
  const loginRes = await userClient.post('/api/auth/login', {
    email: testEmail,
    password: testPassword,
  });
  check('Dang nhap thanh cong -> 200', loginRes.status === 200, loginRes.data);
  check('Nhan duoc cookie session token', userClient.cookies.has('token'));
  check('Nhan duoc cookie csrf_token', userClient.cookies.has('csrf_token'));

  const validCsrf = userClient.cookies.get('csrf_token');
  const sessionToken = userClient.cookies.get('token');

  section('4. Tan cong CSRF: Trinh duyet gui kem cookie token nhung KHONG co header X-CSRF-Token');
  // Mo phong request duoc kich hoat tu trang web doc hai:
  // Browser tu dong gui Cookie (token, csrf_token vi SameSite=None),
  // nhung trang web doc hai khong doc duoc cookie de tao custom header X-CSRF-Token.
  const csrfAttackNoHeader = await fetch(process.env.TEST_BASE + '/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `token=${sessionToken}; csrf_token=${validCsrf}`,
    },
    body: JSON.stringify({
      name: 'Hacked By CSRF',
      phone: '0999999999',
    }),
  });
  const noHeaderData = await csrfAttackNoHeader.json().catch(() => ({}));
  check(
    'PUT /api/auth/profile thieu header X-CSRF-Token phai bi CHAN voi 403 CSRF_INVALID',
    csrfAttackNoHeader.status === 403 && noHeaderData.code === 'CSRF_INVALID',
    noHeaderData
  );

  const dbUserAfterAttack1 = await prisma.user.findUnique({ where: { id: testUserId } });
  check('DB: Thong tin nguoi dung KHONG bi thay doi boi cuoc tan cong', dbUserAfterAttack1.name === 'Nguyen Van Test');

  section('5. Tan cong CSRF: Ke tan cong gia mao header X-CSRF-Token sai');
  const csrfAttackForgedHeader = await fetch(process.env.TEST_BASE + '/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `token=${sessionToken}; csrf_token=${validCsrf}`,
      'X-CSRF-Token': 'attacker-forged-invalid-token',
    },
    body: JSON.stringify({
      name: 'Hacked By Fake Token',
    }),
  });
  const fakeTokenData = await csrfAttackForgedHeader.json().catch(() => ({}));
  check(
    'PUT /api/auth/profile voi X-CSRF-Token sai phai bi CHAN voi 403 CSRF_INVALID',
    csrfAttackForgedHeader.status === 403 && fakeTokenData.code === 'CSRF_INVALID',
    fakeTokenData
  );

  const dbUserAfterAttack2 = await prisma.user.findUnique({ where: { id: testUserId } });
  check('DB: Thong tin nguoi dung van nguyen ven', dbUserAfterAttack2.name === 'Nguyen Van Test');

  section('6. Request chinh chu tu Frontend hop le (mang du Cookie va X-CSRF-Token khop)');
  const legitRes = await fetch(process.env.TEST_BASE + '/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `token=${sessionToken}; csrf_token=${validCsrf}`,
      'X-CSRF-Token': validCsrf,
    },
    body: JSON.stringify({
      name: 'Nguyen Van Test Cap Nhat',
      phone: '0912345678',
      address: { street: '123 Hoang Dieu', city: 'Da Nang' },
    }),
  });
  const legitData = await legitRes.json().catch(() => ({}));
  check('Request hop le co CSRF token khop phai tra ve 200 OK', legitRes.status === 200, legitData);

  const dbUserAfterLegit = await prisma.user.findUnique({ where: { id: testUserId } });
  check('DB: Ho ten da duoc cap nhat thanh cong', dbUserAfterLegit.name === 'Nguyen Van Test Cap Nhat');
  check('DB: So dien thoai da duoc cap nhat thanh cong', dbUserAfterLegit.phone === '0912345678');

  section('7. Che do COOKIE_SAMESITE=lax (Local/Same-origin): CSRF check bo qua an toan');
  process.env.COOKIE_SAMESITE = 'lax';
  const laxRes = await fetch(process.env.TEST_BASE + '/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `token=${sessionToken}; csrf_token=${validCsrf}`,
      // Khong gui header X-CSRF-Token
    },
    body: JSON.stringify({
      name: 'Nguyen Van Test SameSite Lax',
    }),
  });
  const laxData = await laxRes.json().catch(() => ({}));
  check('Khi SameSite=lax, bo qua CSRF check va tra ve 200 OK', laxRes.status === 200, laxData);

  // Don dep test user
  await prisma.user.delete({ where: { id: testUserId } }).catch(() => {});
}

// Khoi dong server va chay test
const app = require('../server');

setTimeout(() => {
  run()
    .then(() => {
      const ok = summary();
      process.exit(ok ? 0 : 1);
    })
    .catch((err) => {
      console.error('Test error:', err);
      process.exit(2);
    });
}, 500);
