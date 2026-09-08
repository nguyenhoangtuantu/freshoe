// Stress: 6 nguoi cung mua khi kho chi con N doi -> phai dung N don thanh cong
const { Client } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const ADDRESS = { name: 'Test', phone: '0900', street: '1 A', city: 'HCM', district: 'Q1', ward: 'P1' };
const BUYERS = 12;
const ROUNDS = 12;

(async () => {
  // Tao san 6 tai khoan (login lai moi vong de tranh rate limit dang ky)
  const clients = [];
  for (let i = 0; i < BUYERS; i++) {
    const c = new Client('u' + i);
    const email = 'stress' + i + '@t.com';
    const password = 'matkhau123';
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      await prisma.user.create({
        data: { name: 'Stress ' + i, email, password: require('bcryptjs').hashSync(password, 10) },
      });
    }
    const r = await c.post('/api/auth/login', { email, password });
    if (r.status !== 200) throw new Error('login that bai: ' + JSON.stringify(r.data));
    clients.push(c);
  }

  let allOk = true;
  console.log('Moi vong: ' + BUYERS + ' nguoi mua dong thoi, kho chi co N doi\n');

  for (let round = 1; round <= ROUNDS; round++) {
    const stock = (round % 3) + 1; // 1, 2, 3 doi
    const v = await prisma.productVariant.findFirst({
      where: { product: { isActive: true } },
      skip: round * 7,
      orderBy: { id: 'asc' },
    });
    await prisma.productVariant.update({ where: { id: v.id }, data: { stock } });

    // Moi nguoi bo 1 doi vao gio
    await Promise.all(clients.map((c) => c.del('/api/cart/clear')));
    await Promise.all(clients.map((c) => c.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 })));

    // Ban dong thoi
    const results = await Promise.all(clients.map((c) => c.post('/api/orders', { shippingAddress: ADDRESS })));

    const ok = results.filter((r) => r.status === 201).length;
    const outOfStock = results.filter((r) => r.data && r.data.code === 'OUT_OF_STOCK').length;
    const other = results.filter((r) => r.status !== 201 && (!r.data || r.data.code !== 'OUT_OF_STOCK'));

    const finalStock = (await prisma.productVariant.findUnique({ where: { id: v.id } })).stock;

    const pass = ok === stock && finalStock === 0 && other.length === 0;
    if (!pass) allOk = false;

    console.log(
      (pass ? 'PASS ' : 'FAIL ') +
        'vong ' + String(round).padStart(2) +
        ' | kho=' + stock +
        ' | thanh cong=' + ok +
        ' | het hang=' + outOfStock +
        ' | loi khac=' + other.length +
        ' | kho con lai=' + finalStock +
        (other.length ? ' >> ' + JSON.stringify(other.map((o) => [o.status, o.data && o.data.code])) : '')
    );
  }

  console.log('\n' + (allOk ? 'TAT CA VONG DEU DUNG — khong ban vuot ton kho, khong am kho' : 'CO VONG SAI'));
  process.exit(allOk ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); }).finally(() => prisma.$disconnect());
