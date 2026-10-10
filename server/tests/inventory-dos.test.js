// tests/inventory-dos.test.js — TDD Reproducer & Verification for Inventory Denial of Service
process.env.PORT = '5091';
process.env.TEST_BASE = 'http://127.0.0.1:5091';

const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const uniq = Date.now();
const testEmail = `guest_dos_${uniq}@test.com`;
const ADDRESS = {
  name: 'Khach Test Dos',
  phone: '0912345678',
  street: '123 Le Duan',
  city: 'Da Nang',
  district: 'Hai Chau',
  ward: 'Thach Thang',
};

async function pickProduct(minStock = 20) {
  return await prisma.productVariant.findFirst({
    where: { stock: { gte: minStock }, product: { isActive: true } },
    include: { product: { select: { id: true, title: true, price: true } } },
    orderBy: { id: 'asc' },
  });
}

async function run() {
  const v = await pickProduct(20);
  if (!v) {
    console.error('Khong tim thay san pham co du ton kho de test!');
    process.exit(1);
  }

  const client = new Client('dos-attacker');

  section('1. Chặn gom hàng với số lượng bất thường (> 5 đôi/mẫu hoặc > 10 đôi/đơn)');
  const excessiveQtyRes = await client.post('/api/orders/guest', {
    items: [{ productId: v.productId, size: v.size, quantity: 50 }],
    contact: { name: 'Gom Hang', email: testEmail, phone: '0912345678' },
    shippingAddress: ADDRESS,
    paymentMethod: 'cod',
  });
  check(
    'Don hang guest so luong qua lon (> 5 doi/item hoac > 10 tong) phai bi chan',
    excessiveQtyRes.status === 400 || excessiveQtyRes.status === 422,
    excessiveQtyRes.data
  );

  section('2. Chặn spam tạo quá nhiều đơn hàng Pending (Flood Pending Orders)');
  // Tao 3 don hang nho hop le
  for (let i = 1; i <= 3; i++) {
    const r = await client.post('/api/orders/guest', {
      items: [{ productId: v.productId, size: v.size, quantity: 1 }],
      contact: { name: 'Khach Normal', email: testEmail, phone: '0912345678' },
      shippingAddress: ADDRESS,
      paymentMethod: 'cod',
    });
    check(`Dat don thu ${i} hop le thanh cong -> 201`, r.status === 201, r.data);
  }

  // Dat don thu 4 trong khi 3 don cu van o trang thai pending
  const fourthOrderRes = await client.post('/api/orders/guest', {
    items: [{ productId: v.productId, size: v.size, quantity: 1 }],
    contact: { name: 'Khach Normal', email: testEmail, phone: '0912345678' },
    shippingAddress: ADDRESS,
    paymentMethod: 'cod',
  });
  check(
    'Dat don thu 4 khi da co 3 don pending phai bi CHAN voi TOO_MANY_PENDING_ORDERS',
    fourthOrderRes.status === 400 && fourthOrderRes.data.code === 'TOO_MANY_PENDING_ORDERS',
    fourthOrderRes.data
  );

  // Don dep test data
  const user = await prisma.user.findUnique({ where: { email: testEmail } });
  if (user) {
    const orders = await prisma.order.findMany({ where: { userId: user.id }, select: { id: true } });
    for (const o of orders) {
      await prisma.orderItem.deleteMany({ where: { orderId: o.id } });
      await prisma.order.delete({ where: { id: o.id } });
      // Hoan lai stock
      await prisma.productVariant.update({ where: { id: v.id }, data: { stock: { increment: 1 } } });
    }
    await prisma.user.delete({ where: { id: user.id } });
  }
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
