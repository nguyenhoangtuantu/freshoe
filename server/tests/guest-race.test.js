const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const ADDRESS = { name: 'Race Guest', phone: '0900', street: '1 A', city: 'HCM', district: 'Q1', ward: 'P1' };
const uniq = Date.now();
const sameNewEmail = 'race-guest' + uniq + '@t.com';

async function pickInStock(minStock) {
  return prisma.productVariant.findFirst({
    where: { stock: { gte: minStock }, product: { isActive: true } },
    orderBy: { id: 'asc' },
  });
}

(async () => {
  section('2 khach checkout DONG THOI voi CUNG 1 email hoan toan moi');
  const v = await pickInStock(10);

  const [r1, r2] = await Promise.all([
    new Client('race1').post('/api/orders/guest', {
      items: [{ productId: v.productId, size: v.size, quantity: 1 }],
      contact: { name: 'Nguoi 1', email: sameNewEmail, phone: '0900' },
      shippingAddress: ADDRESS,
    }),
    new Client('race2').post('/api/orders/guest', {
      items: [{ productId: v.productId, size: v.size, quantity: 1 }],
      contact: { name: 'Nguoi 2', email: sameNewEmail, phone: '0900' },
      shippingAddress: ADDRESS,
    }),
  ]);

  check('Both requests require login', [r1, r2].every(r => r.status === 401 && r.data.code === 'NO_TOKEN'), [r1, r2]);

  const users = await prisma.user.findMany({ where: { email: sameNewEmail } });
  check('No guest created', users.length === 0);

  const orderCount = await prisma.order.count({ where: { user: { email: sameNewEmail } } });
  check('No orders created', orderCount === 0);

  process.exit(summary() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); }).finally(() => prisma.$disconnect());
