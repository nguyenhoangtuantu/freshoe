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

  check('ca 2 request deu thanh cong (khong crash vi unique constraint)', r1.status === 201 && r2.status === 201, { s1: r1.status, s2: r2.status, d1: r1.data, d2: r2.data });

  const users = await prisma.user.findMany({ where: { email: sameNewEmail } });
  check('CHI 1 User duy nhat duoc tao (khong nhan doi)', users.length === 1, { count: users.length });

  const orderCount = await prisma.order.count({ where: { user: { email: sameNewEmail } } });
  check('ca 2 don deu gan vao dung 1 User do', orderCount === 2, { orderCount });

  process.exit(summary() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); }).finally(() => prisma.$disconnect());
