// Test tich hop cho CHECKOUT AUTH — chay that qua HTTP + Supabase
const setRegistrationOtp = require('./registrationOtp');
const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const ADDRESS = { name: 'Khach Le', phone: '0911111111', street: '99 Nguyen Trai', city: 'Ho Chi Minh', district: 'Q5', ward: 'P1' };
const uniq = Date.now();

async function pickInStock(minStock = 5) {
  const v = await prisma.productVariant.findFirst({
    where: { stock: { gte: minStock }, product: { isActive: true } },
    include: { product: { select: { id: true, title: true, price: true } } },
    orderBy: { id: 'asc' },
  });
  return v;
}

async function main() {
  const guest = new Client('guest');
  const guestEmail = 'guest' + uniq + '@t.com';

  // ---------------- DAT HANG KHACH (khong dang nhap) ----------------
  section('Dat hang khach vang lai');

  let r = await guest.get('/api/cart');
  check('khach KHONG the goi /api/cart (can dang nhap that)', r.status === 401, r.data);

  const v1 = await pickInStock(10);
  const stockBefore = v1.stock;

  for (const path of ['/api/orders', '/api/orders/guest']) {
    const result = await guest.post(path, {
      items: [{ productId: v1.productId, size: v1.size, quantity: 2 }],
      contact: { ...ADDRESS, email: guestEmail },
      shippingAddress: ADDRESS,
    });
    check(path + ' requires login', result.status === 401 && result.data.code === 'NO_TOKEN', result.data);
  }
  check('No guest account created', !(await prisma.user.findUnique({ where: { email: guestEmail } })));
  const variant = await prisma.productVariant.findUnique({ where: { id: v1.id } });
  check('Stock unchanged', variant.stock === stockBefore);

  // Historical guest orders predate mandatory login.
  const legacy = await prisma.user.create({
    data: {
      name: ADDRESS.name, email: guestEmail, isGuest: true,
      orders: { create: [1, 2].map(n => ({
        orderNumber: `OLD-${uniq}-${n}`, subtotal: 100, total: 100,
        shippingAddress: JSON.stringify(ADDRESS),
      })) },
    },
  });
  try {
    await runLookup(guestEmail);
  } finally {
    await prisma.order.deleteMany({ where: { userId: legacy.id } });
    await prisma.user.delete({ where: { id: legacy.id } });
  }
}

async function runLookup(guestEmail) {
  section('Tra cuu don (khong dang nhap)');

  const guestUserRow = await prisma.user.findUnique({ where: { email: guestEmail } });
  const anOrder = await prisma.order.findFirst({ where: { userId: guestUserRow.id }, orderBy: { id: 'asc' } });

  const anon = new Client('anon-lookup');
  let r = await anon.get('/api/orders/lookup?orderNumber=' + encodeURIComponent(anOrder.orderNumber) + '&email=' + encodeURIComponent(guestEmail));
  check('tra cuu dung ma + dung email -> 200', r.status === 200, r.data);
  check('tra ve dung don', r.data.order && r.data.order.orderNumber === anOrder.orderNumber, r.data);
  check('KHONG lo user.id/name', r.data.order && !r.data.order.user, r.data.order);

  r = await anon.get('/api/orders/lookup?orderNumber=' + encodeURIComponent(anOrder.orderNumber) + '&email=sai@email.com');
  check('sai email -> 404', r.status === 404, r.data);

  r = await anon.get('/api/orders/lookup?orderNumber=ORD-KHONG-TON-TAI&email=' + encodeURIComponent(guestEmail));
  check('ma don khong ton tai -> 404', r.status === 404, r.data);

  r = await anon.get('/api/orders/lookup?orderNumber=&email=' + encodeURIComponent(guestEmail));
  check('thieu orderNumber -> 422', r.status === 422, r.data);

  await runUpgrade(guestEmail);
}

async function runUpgrade(guestEmail) {
  section('Khach dang ky that -> nang cap tai khoan, giu nguyen lich su');

  const guestUserBefore = await prisma.user.findUnique({ where: { email: guestEmail } });
  const ordersBefore = await prisma.order.count({ where: { userId: guestUserBefore.id } });
  check('truoc khi dang ky da co 2 don khach', ordersBefore === 2, { ordersBefore });

  const c = new Client('upgrade');
  const tryWithoutOtp = await c.post('/api/auth/register', { name: 'Nguyen Van That', email: guestEmail, password: 'matkhaumoi123' });
  check('dang ky email khach cu ma KHONG co OTP -> bi chan 403 OTP_REQUIRED', tryWithoutOtp.status === 403 && tryWithoutOtp.data.code === 'OTP_REQUIRED', tryWithoutOtp.data);

  check('Registration keeps OTP private', !('debugOtp' in tryWithoutOtp.data.details));
  const validOtp = await setRegistrationOtp(prisma, guestEmail);
  const r = await c.post('/api/auth/register', { name: 'Nguyen Van That', email: guestEmail, password: 'matkhaumoi123', otp: validOtp });
  check('dang ky co OTP hop le -> 201 (KHONG bao EMAIL_TAKEN)', r.status === 201, r.data);
  check('id User GIU NGUYEN (khong tao ban ghi moi)', r.data.user && r.data.user.id === guestUserBefore.id, { old: guestUserBefore.id, new: r.data.user && r.data.user.id });
  check('sau nang cap: role user, isGuest bien mat khoi response', r.data.user.role === 'user', r.data.user);

  const upgraded = await prisma.user.findUnique({ where: { email: guestEmail } });
  check('DB: isGuest chuyen thanh false', upgraded.isGuest === false, upgraded);
  check('DB: co password roi (dang nhap binh thuong duoc)', !!upgraded.password, { hasPassword: !!upgraded.password });

  // Dang nhap that bang mat khau vua dat
  const login = new Client('after-upgrade-login');
  const loginRes = await login.post('/api/auth/login', { email: guestEmail, password: 'matkhaumoi123' });
  check('dang nhap duoc bang mat khau vua dat', loginRes.status === 200, loginRes.data);

  const ordersRes = await login.get('/api/orders');
  check('GET /api/orders (dang nhap that) tra ve DUNG 2 don khach truoc day', ordersRes.data.orders.length === 2, ordersRes.data.orders.map((o) => o.orderNumber));

  // Dang ky lai lan 2 voi email da la tai khoan that -> phai bao EMAIL_TAKEN nhu binh thuong
  const dup = new Client('dup-register');
  const r2 = await dup.post('/api/auth/register', { name: 'X', email: guestEmail, password: 'khac123456' });
  check('dang ky lai email DA la tai khoan that -> 409 EMAIL_TAKEN', r2.status === 409 && r2.data.code === 'EMAIL_TAKEN', r2.data);

  // Guest MOI (chua tung mua) dang ky binh thuong van hoat dong qua OTP
  section('Dang ky email hoan toan moi (chua tung la khach) van binh thuong');
  const freshEmail = 'fresh' + uniq + '@t.com';
  const freshClient = new Client('fresh');
  const r3 = await freshClient.post('/api/auth/register', { name: 'Nguoi Moi', email: freshEmail, password: 'matkhau123' });
  check('dang ky email moi hoan toan -> yeu cau OTP', r3.status === 403 && r3.data.code === 'OTP_REQUIRED', r3.data);
  const otpFresh = await setRegistrationOtp(prisma, freshEmail);
  const r4 = await freshClient.post('/api/auth/register', { name: 'Nguoi Moi', email: freshEmail, password: 'matkhau123', otp: otpFresh });
  check('kich hoat OTP -> 201', r4.status === 201, r4.data);
  const freshRow = await prisma.user.findUnique({ where: { email: freshEmail } });
  check('isGuest = false ngay tu dau', freshRow.isGuest === false, freshRow);
}

main()
  .then(() => process.exit(summary() ? 0 : 1))
  .catch((e) => { console.error('\nTEST CRASH:', e); process.exit(2); })
  .finally(() => prisma.$disconnect());
