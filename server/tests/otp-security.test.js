// tests/otp-security.test.js — TDD Reproducer & Verification for Guest Takeover Protection
process.env.PORT = '5089';
process.env.TEST_BASE = 'http://127.0.0.1:5089';

const setRegistrationOtp = require('./registrationOtp');
const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const uniq = Date.now();
const victimEmail = `victim_${uniq}@test.com`;

async function run() {
  section('1. Chuan bi tai khoan khach (Guest victim)');
  const victim = await prisma.user.create({
    data: {
      name: 'Nan Nhan Khach',
      email: victimEmail,
      phone: '0988888888',
      password: null,
      isGuest: true,
      role: 'user',
    },
  });
  check('Tao san tai khoan khach isGuest=true', victim.isGuest === true && victim.password === null);

  section('2. Ke tan cong thu dang ky email cua nan nhan ma KHONG co OTP');
  const attacker = new Client('attacker');
  const attackRes = await attacker.post('/api/auth/register', {
    name: 'Ke Tan Cong',
    email: victimEmail,
    password: 'AttackerPassword123!',
  });

  check('Server phai CHAN va tra ve OTP_REQUIRED', attackRes.status === 403 && attackRes.data.code === 'OTP_REQUIRED', attackRes);
  check('Ke tan cong KHONG nhan duoc cookie phien dang nhap', !attacker.cookies.has('token'), [...attacker.cookies.keys()]);

  const dbVictimAfterAttack = await prisma.user.findUnique({ where: { email: victimEmail } });
  check('DB: isGuest van phai la true', dbVictimAfterAttack.isGuest === true);
  check('DB: password van phai la null (chua bi chiem doat)', dbVictimAfterAttack.password === null);

  section('3. Ke tan cong thu doan OTP sai');
  const wrongOtpRes = await attacker.post('/api/auth/register', {
    name: 'Ke Tan Cong',
    email: victimEmail,
    password: 'AttackerPassword123!',
    otp: '999999',
  });
  check('OTP sai phai bi tu choi voi INVALID_OTP', wrongOtpRes.status === 400 && wrongOtpRes.data.code === 'INVALID_OTP', wrongOtpRes);

  section('4. Chu tai khoan yeu cau gui OTP va xac minh thanh cong');
  const owner = new Client('owner');
  // Reset cooldown de test send-otp
  await prisma.emailOtp.updateMany({
    where: { email: victimEmail },
    data: { updatedAt: new Date(Date.now() - 70000) },
  }).catch(() => {});

  const sendOtpRes = await owner.post('/api/auth/send-otp', { email: victimEmail, purpose: 'registration' });
  check('Goi send-otp thanh cong -> 200', sendOtpRes.status === 200, sendOtpRes);

  // Lay OTP duoc luu (trong test moi truong co the doc tu DB hoac helper)
  const otpRecord = await prisma.emailOtp.findFirst({ where: { email: victimEmail } });
  check('Ban ghi OTP da duoc tao trong DB', !!otpRecord);

  check('Send OTP keeps code private', !('debugOtp' in sendOtpRes.data));
  const validOtp = await setRegistrationOtp(prisma, victimEmail);

  const upgradeRes = await owner.post('/api/auth/register', {
    name: 'Nan Nhan Chinh Chu',
    email: victimEmail,
    password: 'MatKhauChinhChu123!',
    otp: validOtp,
  });

  check('Co OTP dung -> nang cap thanh cong (201)', upgradeRes.status === 201, upgradeRes);
  check('Chinh chu nhan duoc cookie token', owner.cookies.has('token'));

  const dbVictimAfterUpgrade = await prisma.user.findUnique({ where: { email: victimEmail } });
  check('DB: isGuest chuyen thanh false', dbVictimAfterUpgrade.isGuest === false);
  check('DB: password da duoc cap nhat', !!dbVictimAfterUpgrade.password);

  section('5. Thu dung lai OTP cu (Replay Attack)');
  const replayRes = await attacker.post('/api/auth/register', {
    name: 'Ke Tan Cong Replay',
    email: victimEmail,
    password: 'AttackerPassword123!',
    otp: validOtp,
  });
  check('Khong the dung lai OTP cu (da bi huy hoac tai khoan da thanh that)', replayRes.status === 409 && replayRes.data.code === 'EMAIL_TAKEN', replayRes);

  // Don dep test
  await prisma.order.deleteMany({ where: { userId: victim.id } }).catch(() => {});
  await prisma.user.delete({ where: { id: victim.id } }).catch(() => {});
  await prisma.emailOtp.deleteMany({ where: { email: victimEmail } }).catch(() => {});
}

// Chay test tren PORT 5089
process.env.PORT = '5089';
process.env.TEST_BASE = 'http://127.0.0.1:5089';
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
