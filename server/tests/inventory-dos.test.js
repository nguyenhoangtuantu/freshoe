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

  section('Anonymous requests cannot reserve stock');
  for (const quantity of [50, 1, 1, 1, 1]) {
    const response = await client.post('/api/orders/guest', {
      items: [{ productId: v.productId, size: v.size, quantity }],
      contact: { ...ADDRESS, email: testEmail },
      shippingAddress: ADDRESS,
      paymentMethod: 'cod',
    });
    check(`Reject anonymous quantity ${quantity}`, response.status === 401 && response.data.code === 'NO_TOKEN', response.data);
  }
  const after = await prisma.productVariant.findUnique({ where: { id: v.id } });
  check('Stock unchanged', after.stock === v.stock);
  check('No pending orders', await prisma.order.count({ where: { user: { email: testEmail } } }) === 0);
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
