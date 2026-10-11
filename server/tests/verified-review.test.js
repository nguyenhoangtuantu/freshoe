// tests/verified-review.test.js — TDD Verification for Verified Reviews / Anti-Review Bombing
process.env.PORT = '5095';
process.env.TEST_BASE = 'http://127.0.0.1:5095';

const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

const uniq = Date.now();
let testProductId = null;
let otherProductId = null;
let user1 = null;
let user2 = null;

const ADDRESS = {
  name: 'Reviewer Test',
  phone: '0901234567',
  street: '123 Test Street',
  city: 'Da Nang',
};

async function setup() {
  // Lay 2 san pham de test
  const products = await prisma.product.findMany({
    where: { isActive: true },
    take: 2,
    orderBy: { id: 'asc' },
  });
  if (products.length < 2) {
    console.error('Can it nhat 2 san pham de chay test!');
    process.exit(1);
  }
  testProductId = products[0].id;
  otherProductId = products[1].id;

  const hashedPassword = await bcrypt.hash('Password123!', 10);

  // Tao User 1
  user1 = await prisma.user.create({
    data: {
      name: 'User One',
      email: `user_rev1_${uniq}@test.com`,
      phone: '0901111111',
      password: hashedPassword,
      isGuest: false,
      role: 'user',
    },
  });

  // Tao User 2
  user2 = await prisma.user.create({
    data: {
      name: 'User Two',
      email: `user_rev2_${uniq}@test.com`,
      phone: '0902222222',
      password: hashedPassword,
      isGuest: false,
      role: 'user',
    },
  });
}

async function run() {
  await setup();

  const client1 = new Client('user-1');
  await client1.post('/api/auth/login', { email: user1.email, password: 'Password123!' });

  const client2 = new Client('user-2');
  await client2.post('/api/auth/login', { email: user2.email, password: 'Password123!' });

  section('1. Nguoi dung chua tung mua san pham thu danh gia (Fake Review / Bombing)');
  const unpurchasedRes = await client1.post('/api/reviews', {
    productId: testProductId,
    rating: 1,
    comment: 'Dim hang: san pham rat te!',
  });
  check(
    'Chua tung mua san pham phai bi CHAN voi 403 PURCHASE_REQUIRED',
    unpurchasedRes.status === 403 && unpurchasedRes.data.code === 'PURCHASE_REQUIRED',
    unpurchasedRes.data
  );

  section('2. Nguoi dung da dat hang nhung don dang Pending / Shipping (chua nhan hang)');
  const pendingOrder = await prisma.order.create({
    data: {
      userId: user1.id,
      orderNumber: `ORD_PEND_${uniq}`,
      status: 'pending',
      subtotal: 100,
      total: 100,
      shippingAddress: JSON.stringify(ADDRESS),
      items: {
        create: [
          {
            productId: testProductId,
            productTitle: 'Giay Test',
            productImage: '',
            size: '9',
            quantity: 1,
            price: 100,
          },
        ],
      },
    },
  });

  const pendingReviewRes = await client1.post('/api/reviews', {
    productId: testProductId,
    rating: 5,
    comment: 'Don dang pending ma doi danh gia',
  });
  check(
    'Don hang dang pending (chua delivered) phai bi CHAN voi 403 PURCHASE_REQUIRED',
    pendingReviewRes.status === 403 && pendingReviewRes.data.code === 'PURCHASE_REQUIRED',
    pendingReviewRes.data
  );

  // Cap nhat thanh shipping
  await prisma.order.update({
    where: { id: pendingOrder.id },
    data: { status: 'shipping' },
  });

  const shippingReviewRes = await client1.post('/api/reviews', {
    productId: testProductId,
    rating: 5,
    comment: 'Don dang giao ma doi danh gia',
  });
  check(
    'Don hang dang shipping (chua delivered) phai bi CHAN voi 403 PURCHASE_REQUIRED',
    shippingReviewRes.status === 403 && shippingReviewRes.data.code === 'PURCHASE_REQUIRED',
    shippingReviewRes.data
  );

  section('3. Nguoi dung co don Delivered nhung la san pham KHAC (khong phai san pham nay)');
  const otherDeliveredOrder = await prisma.order.create({
    data: {
      userId: user2.id,
      orderNumber: `ORD_OTHER_${uniq}`,
      status: 'delivered',
      subtotal: 100,
      total: 100,
      shippingAddress: JSON.stringify(ADDRESS),
      items: {
        create: [
          {
            productId: otherProductId, // San pham khac!
            productTitle: 'Giay Khac',
            productImage: '',
            size: '9',
            quantity: 1,
            price: 100,
          },
        ],
      },
    },
  });

  const otherReviewRes = await client2.post('/api/reviews', {
    productId: testProductId, // Thu danh gia san pham chua tung mua
    rating: 1,
    comment: 'Dung don san pham khac de danh gia san pham nay',
  });
  check(
    'Chi co don delivered cua san pham khac van bi CHAN voi 403 PURCHASE_REQUIRED',
    otherReviewRes.status === 403 && otherReviewRes.data.code === 'PURCHASE_REQUIRED',
    otherReviewRes.data
  );

  section('4. Don hang duoc cap nhat Delivered cho dung san pham -> Danh gia thanh cong (201)');
  await prisma.order.update({
    where: { id: pendingOrder.id },
    data: { status: 'delivered' },
  });

  const validReviewRes = await client1.post('/api/reviews', {
    productId: testProductId,
    rating: 5,
    comment: 'Da nhan hang thuc te, giay rat dep va em chan!',
  });
  check('Da mua va nhan hang thanh cong -> Danh gia duoc phep (201)', validReviewRes.status === 201, validReviewRes.data);
  check('Khong lam lo email cua nguoi danh gia', !JSON.stringify(validReviewRes.data).includes('@'));

  section('5. Danh gia lan 2 tren cung san pham -> 409 ALREADY_REVIEWED');
  const duplicateReviewRes = await client1.post('/api/reviews', {
    productId: testProductId,
    rating: 4,
    comment: 'Thu danh gia lan 2',
  });
  check(
    'Moi khach hang chi duoc danh gia 1 lan tren 1 san pham -> 409 ALREADY_REVIEWED',
    duplicateReviewRes.status === 409 && duplicateReviewRes.data.code === 'ALREADY_REVIEWED',
    duplicateReviewRes.data
  );

  // Don dep test
  await prisma.review.deleteMany({ where: { productId: testProductId, userId: user1.id } }).catch(() => {});
  await prisma.orderItem.deleteMany({ where: { orderId: { in: [pendingOrder.id, otherDeliveredOrder.id] } } }).catch(() => {});
  await prisma.order.deleteMany({ where: { id: { in: [pendingOrder.id, otherDeliveredOrder.id] } } }).catch(() => {});
  await prisma.user.deleteMany({ where: { id: { in: [user1.id, user2.id] } } }).catch(() => {});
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
