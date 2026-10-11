// tests/coupon-harvesting.test.js — TDD Verification for Coupon Harvesting Defense
process.env.PORT = '5094';
process.env.TEST_BASE = 'http://127.0.0.1:5094';

const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const uniq = Date.now();
const testCouponCode = `HARVEST_${uniq}`.slice(0, 20);

const ADDRESS_1 = {
  name: 'Nguyen Van A',
  phone: '0905111222',
  street: '123 Le Loi',
  city: 'Da Nang',
};

const ADDRESS_SAME_PHONE = {
  name: 'Tran Thi B',
  phone: '0905111222', // Cung so dien thoai voi ADDRESS_1
  street: '456 Tran Phu',
  city: 'Da Nang',
};

const ADDRESS_DIFF_PHONE = {
  name: 'Le Van C',
  phone: '0905333444', // So dien thoai khac
  street: '789 Nguyen Hue',
  city: 'Da Nang',
};

async function pickProduct() {
  return await prisma.productVariant.findFirst({
    where: { stock: { gte: 10 }, product: { isActive: true } },
    include: { product: { select: { id: true, title: true, price: true } } },
    orderBy: { id: 'asc' },
  });
}

async function run() {
  const v = await pickProduct();
  if (!v) {
    console.error('Khong tim thay san pham co du ton kho!');
    process.exit(1);
  }

  section('1. Chuan bi ma giam gia co gioi han usagePerUser = 1');
  const now = new Date();
  const coupon = await prisma.coupon.create({
    data: {
      code: testCouponCode,
      type: 'fixed',
      value: 10,
      minOrderAmount: 0,
      usageLimit: 10,
      usedCount: 0,
      usagePerUser: 1,
      startDate: new Date(now.getFullYear(), now.getMonth(), 1),
      endDate: new Date(now.getFullYear() + 1, now.getMonth(), 1),
      isActive: true,
    },
  });
  check('Tao coupon thanh cong voi usagePerUser=1, usedCount=0', coupon.usagePerUser === 1 && coupon.usedCount === 0);

  section('2. Ke tan cong dung Guest Checkout voi email ao de ap dung ma giam gia');
  const guest1 = new Client('guest-attacker-1');
  const guest1Res = await guest1.post('/api/orders/guest', {
    items: [{ productId: v.productId, size: v.size, quantity: 1 }],
    contact: { name: 'Guest 1', email: `guest1_${uniq}@tempmail.com`, phone: '0905111222' },
    shippingAddress: ADDRESS_1,
    couponCode: testCouponCode,
    paymentMethod: 'cod',
  });

  check(
    'Guest Checkout dung coupon phai bi CHAN voi COUPON_REQUIRES_LOGIN',
    guest1Res.status === 400 && guest1Res.data.code === 'COUPON_REQUIRES_LOGIN',
    guest1Res.data
  );

  const couponCheck1 = await prisma.coupon.findUnique({ where: { id: coupon.id } });
  check('usedCount cua coupon KHONG bi tang boi guest checkout', couponCheck1.usedCount === 0);

  section('3. Ke tan cong doi sang email ao khac van bi chan');
  const guest2 = new Client('guest-attacker-2');
  const guest2Res = await guest2.post('/api/orders/guest', {
    items: [{ productId: v.productId, size: v.size, quantity: 1 }],
    contact: { name: 'Guest 2', email: `guest2_${uniq}@anothermail.com`, phone: '0905999888' },
    shippingAddress: { ...ADDRESS_1, phone: '0905999888' },
    couponCode: testCouponCode,
    paymentMethod: 'cod',
  });

  check(
    'Guest Checkout voi email ao khac van bi CHAN voi COUPON_REQUIRES_LOGIN',
    guest2Res.status === 400 && guest2Res.data.code === 'COUPON_REQUIRES_LOGIN',
    guest2Res.data
  );

  section('4. Tai khoan da dang nhap dat hang voi coupon -> Thanh cong lan 1');
  const user1Email = `user1_${uniq}@test.com`;
  const hashedPassword = await bcrypt.hash('Password123!', 10);
  const user1 = await prisma.user.create({
    data: {
      name: 'User 1 Real',
      email: user1Email,
      phone: '0905111222',
      password: hashedPassword,
      isGuest: false,
      role: 'user',
    },
  });

  const client1 = new Client('user-1');
  await client1.post('/api/auth/login', { email: user1Email, password: 'Password123!' });

  // Them vao gio hang DB
  await client1.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });

  const user1OrderRes = await client1.post('/api/orders', {
    shippingAddress: ADDRESS_1,
    couponCode: testCouponCode,
    paymentMethod: 'cod',
  });

  check('User da dang nhap dat hang voi coupon thanh cong -> 201', user1OrderRes.status === 201, user1OrderRes.data);

  const couponCheck2 = await prisma.coupon.findUnique({ where: { id: coupon.id } });
  check('usedCount cua coupon da tang len 1', couponCheck2.usedCount === 1);

  section('5. User 1 thu dat lai lan 2 voi cung ma -> Bi chan boi per-user limit');
  await client1.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });
  const user1SecondOrderRes = await client1.post('/api/orders', {
    shippingAddress: ADDRESS_1,
    couponCode: testCouponCode,
    paymentMethod: 'cod',
  });

  check(
    'User 1 dat lan 2 bi CHAN boi COUPON_PER_USER_LIMIT',
    user1SecondOrderRes.status === 400 && user1SecondOrderRes.data.code === 'COUPON_PER_USER_LIMIT',
    user1SecondOrderRes.data
  );

  section('6. User 2 (tai khoan khac) thu dung ma nhung ship ve cung so dien thoai');
  const user2Email = `user2_${uniq}@test.com`;
  const user2 = await prisma.user.create({
    data: {
      name: 'User 2 Real',
      email: user2Email,
      phone: '0905111222', // Cung so dien thoai
      password: hashedPassword,
      isGuest: false,
      role: 'user',
    },
  });

  const client2 = new Client('user-2');
  await client2.post('/api/auth/login', { email: user2Email, password: 'Password123!' });

  await client2.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });
  const user2SamePhoneRes = await client2.post('/api/orders', {
    shippingAddress: ADDRESS_SAME_PHONE,
    couponCode: testCouponCode,
    paymentMethod: 'cod',
  });

  check(
    'User 2 ship ve cung so dien thoai phai bi CHAN boi COUPON_PER_PHONE_LIMIT',
    user2SamePhoneRes.status === 400 && user2SamePhoneRes.data.code === 'COUPON_PER_PHONE_LIMIT',
    user2SamePhoneRes.data
  );

  section('7. User 3 (tai khoan khac) ship ve so dien thoai KHAC -> Thanh cong');
  const user3Email = `user3_${uniq}@test.com`;
  const user3 = await prisma.user.create({
    data: {
      name: 'User 3 Real',
      email: user3Email,
      phone: '0905333444', // So dien thoai khac
      password: hashedPassword,
      isGuest: false,
      role: 'user',
    },
  });

  const client3 = new Client('user-3');
  await client3.post('/api/auth/login', { email: user3Email, password: 'Password123!' });

  await client3.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });
  const user3DiffPhoneRes = await client3.post('/api/orders', {
    shippingAddress: ADDRESS_DIFF_PHONE,
    couponCode: testCouponCode,
    paymentMethod: 'cod',
  });

  check('User 3 hop le dat hang voi coupon thanh cong -> 201', user3DiffPhoneRes.status === 201, user3DiffPhoneRes.data);

  // Don dep test
  await prisma.orderItem.deleteMany({ where: { order: { couponCode: testCouponCode } } }).catch(() => {});
  await prisma.order.deleteMany({ where: { couponCode: testCouponCode } }).catch(() => {});
  await prisma.couponUsage.deleteMany({ where: { couponId: coupon.id } }).catch(() => {});
  await prisma.coupon.delete({ where: { id: coupon.id } }).catch(() => {});
  await prisma.user.deleteMany({ where: { id: { in: [user1.id, user2.id, user3.id] } } }).catch(() => {});
}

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
