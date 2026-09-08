const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  const A = new Client('A');
  const u = Date.now();
  await A.post('/api/auth/register', { name: 'Test', email: 'r' + u + '@t.com', password: 'matkhau123' });

  // Chon 1 variant roi ep ton kho ve dung 4 doi
  const v = await prisma.productVariant.findFirst({
    where: { product: { isActive: true } }, orderBy: { id: 'asc' },
  });
  await prisma.productVariant.update({ where: { id: v.id }, data: { stock: 4 } });

  section('Vuot ton kho (so luong hop le, <= 99)');
  let r = await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 5 });
  check('them 5 khi kho con 4 -> 400 OUT_OF_STOCK', r.status === 400 && r.data.code === 'OUT_OF_STOCK', r.data);
  check('thong bao noi ro con bao nhieu', /con 4/.test(r.data.error), r.data.error);

  r = await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 4 });
  check('them dung 4 -> OK', r.status === 201 && r.data.items[0].quantity === 4, r.data);

  r = await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });
  check('them them 1 (tong 5) -> chan vi tinh TONG, khong tinh rieng phan them', r.status === 400 && r.data.code === 'OUT_OF_STOCK', r.data);

  r = await A.put('/api/cart/update', { cartItemId: (await A.get('/api/cart')).data.items[0].cartItemId, quantity: 99 });
  check('update len 99 khi kho 4 -> 400 OUT_OF_STOCK', r.status === 400 && r.data.code === 'OUT_OF_STOCK', r.data);

  section('Merge vuot ton kho -> cat bot');
  const B = new Client('B');
  await B.post('/api/auth/register', { name: 'Test B', email: 's' + u + '@t.com', password: 'matkhau123' });
  r = await B.post('/api/cart/merge', { items: [{ productId: v.productId, size: v.size, quantity: 20 }] });
  check('merge 20 khi kho 4 -> 200 (khong vo)', r.status === 200, r.data);
  check('merge cat xuong con 4', r.data.items[0] && r.data.items[0].quantity === 4, r.data.items);
  check('bao skipped voi ly do OUT_OF_STOCK', r.data.skipped.length === 1 && r.data.skipped[0].reason === 'OUT_OF_STOCK', r.data.skipped);
  check('skipped ghi ro requested/merged', r.data.skipped[0].requested === 20 && r.data.skipped[0].merged === 4, r.data.skipped);

  section('Merge SP het sach hang');
  await prisma.productVariant.update({ where: { id: v.id }, data: { stock: 0 } });
  const C = new Client('C');
  await C.post('/api/auth/register', { name: 'Test C', email: 't' + u + '@t.com', password: 'matkhau123' });
  r = await C.post('/api/cart/merge', { items: [{ productId: v.productId, size: v.size, quantity: 2 }] });
  check('kho = 0 -> bo qua mon do, gio rong', r.status === 200 && r.data.items.length === 0, r.data);
  check('van bao skipped cho FE biet', r.data.skipped.length === 1, r.data.skipped);

  section('Validation chan so luong phi ly');
  r = await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 9999 });
  check('quantity 9999 -> 422 VALIDATION_ERROR (chan tu tang validate)', r.status === 422 && r.data.code === 'VALIDATION_ERROR', r.data);
  r = await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: -1 });
  check('quantity am -> 422', r.status === 422, r.data);

  process.exit(summary() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); }).finally(() => prisma.$disconnect());
