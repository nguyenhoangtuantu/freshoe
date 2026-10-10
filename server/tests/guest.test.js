// Test tich hop cho GUEST CHECKOUT — chay that qua HTTP + Supabase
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

  r = await guest.post('/api/orders/guest', {
    items: [{ productId: v1.productId, size: v1.size, quantity: 2 }],
    contact: { name: 'Nguyen Van Khach', email: guestEmail, phone: '0911111111' },
    shippingAddress: ADDRESS,
    paymentMethod: 'cod',
  });
  check('dat hang khach -> 201, KHONG can cookie dang nhap', r.status === 201, r.data);
  check('khach KHONG nhan duoc cookie token (van la an danh)', !guest.cookies.has('token'), [...guest.cookies.keys()]);
  const order1 = r.data.order;
  check('tra ve guestEmail de FE nhac nho', r.data.guestEmail === guestEmail, r.data.guestEmail);
  check('subtotal dung', order1.subtotal === Number(v1.product.price) * 2, order1);

  const afterStock = (await prisma.productVariant.findUnique({ where: { id: v1.id } })).stock;
  check('ton kho bi tru dung (giong het luong dang nhap)', afterStock === stockBefore - 2, { before: stockBefore, after: afterStock });

  const guestUserRow = await prisma.user.findUnique({ where: { email: guestEmail } });
  check('tao User voi isGuest=true', guestUserRow && guestUserRow.isGuest === true, guestUserRow);
  check('User khach KHONG co password', guestUserRow && guestUserRow.password === null, guestUserRow);

  // ---------------- KHACH MUA LAN 2 (cung email) -> gop chung lich su ----------------
  section('Khach mua lan 2 -> gop vao cung 1 User');
  const v2 = await pickInStock(10);

  r = await guest.post('/api/orders/guest', {
    items: [{ productId: v2.productId, size: v2.size, quantity: 1 }],
    contact: { name: 'Nguyen Van Khach', email: guestEmail, phone: '0911111111' },
    shippingAddress: ADDRESS,
  });
  check('dat hang lan 2 -> 201', r.status === 201, r.data);

  const orderCount = await prisma.order.count({ where: { userId: guestUserRow.id } });
  check('ca 2 don deu gan vao CUNG 1 User (lich su gop chung)', orderCount === 2, { orderCount, userId: guestUserRow.id });

  // ---------------- VALIDATION ----------------
  section('Validation dat hang khach');

  r = await guest.post('/api/orders/guest', {
    items: [],
    contact: { name: 'X', email: 'a@b.com', phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('gio hang rong -> 422', r.status === 422, r.data);

  r = await guest.post('/api/orders/guest', {
    items: [{ productId: v1.productId, size: v1.size, quantity: 1 }],
    contact: { name: 'X', email: 'khong-phai-email', phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('email sai dinh dang -> 422', r.status === 422, r.data);

  r = await guest.post('/api/orders/guest', {
    items: [{ productId: v1.productId, size: v1.size, quantity: 1 }],
    contact: { name: 'X', email: 'a@b.com', phone: '090' },
    shippingAddress: { name: 'X' },
  });
  check('thieu truong dia chi -> 422', r.status === 422, r.data);

  r = await guest.post('/api/orders/guest', {
    items: [{ productId: 999999, size: '9', quantity: 1 }],
    contact: { name: 'X', email: 'khongco' + uniq + '@t.com', phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('SP khong ton tai -> 404', r.status === 404, r.data);

  r = await guest.post('/api/orders/guest', {
    items: [{ productId: v1.productId, size: v1.size, quantity: 999 }],
    contact: { name: 'X', email: 'khongco2' + uniq + '@t.com', phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('quantity phi ly -> 422 (chan o tang validate)', r.status === 422, r.data);

  const vSmall = await prisma.productVariant.findFirst({ where: { product: { isActive: true } }, orderBy: { id: 'asc' } });
  await prisma.productVariant.update({ where: { id: vSmall.id }, data: { stock: 1 } });
  r = await guest.post('/api/orders/guest', {
    items: [{ productId: vSmall.productId, size: vSmall.size, quantity: 5 }],
    contact: { name: 'X', email: 'khongco3' + uniq + '@t.com', phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('vuot ton kho that -> 400 OUT_OF_STOCK', r.status === 400 && r.data.code === 'OUT_OF_STOCK', r.data);

  const v3 = await pickInStock(10);
  r = await guest.post('/api/orders/guest', {
    items: [
      { productId: v3.productId, size: v3.size, quantity: 1 },
      { productId: v3.productId, size: v3.size, quantity: 2 },
    ],
    contact: { name: 'X', email: 'gop' + uniq + '@t.com', phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('gop 2 dong trung productId+size -> 201', r.status === 201, r.data);
  check('gop dung thanh 1 dong voi qty=3', r.data.order.items.length === 1 && r.data.order.items[0].quantity === 3, r.data.order.items);

  await runEmailConflict(guest, guestEmail);
}

async function runEmailConflict(guest, guestEmail) {
  section('Email da co tai khoan that -> tu choi guest checkout');

  const realUser = new Client('real');
  const realEmail = 'real' + uniq + '@t.com';
  const reg1 = await realUser.post('/api/auth/register', { name: 'Nguoi That', email: realEmail, password: 'matkhau123' });
  const otp1 = reg1.data.details?.debugOtp;
  await realUser.post('/api/auth/register', { name: 'Nguoi That', email: realEmail, password: 'matkhau123', otp: otp1 });

  const v = await pickInStock(10);
  const r = await new Client('attacker').post('/api/orders/guest', {
    items: [{ productId: v.productId, size: v.size, quantity: 1 }],
    contact: { name: 'Gia Mao', email: realEmail, phone: '090' },
    shippingAddress: ADDRESS,
  });
  check('checkout guest bang email nguoi that -> 409 EMAIL_HAS_ACCOUNT', r.status === 409 && r.data.code === 'EMAIL_HAS_ACCOUNT', r.data);

  const realUserOrders = await prisma.order.count({ where: { user: { email: realEmail } } });
  check('KHONG co don la nao bi gan vao tai khoan that', realUserOrders === 0, { realUserOrders });

  await runLookup(guestEmail);
}

async function runLookup(guestEmail) {
  section('Tra cuu don (khong dang nhap)');

  const guestUserRow = await prisma.user.findUnique({ where: { email: guestEmail } });
  const anOrder = await prisma.order.findFirst({ where: { userId: guestUserRow.id }, orderBy: { id: 'asc' } });

  const anon = new Client('anon-lookup');
  let r = await anon.get('/api/orders/lookup?orderNumber=' + encodeURIComponent(anOrder.orderNumber) + '&email=' + encodeURIComponent(guestEmail));
  check('tra cuu dung ma + dung email -> 200', r.status === 200, r.data);
  check('tra ve dung don', r.data.order && r.data.order.orderNumber === anOrder.orderNumber, r.data);
  check('KHONG lo user.id/name', !r.data.order.user, r.data.order);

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

  // Lay debugOtp tu response (dev mode) hoac goi send-otp
  const validOtp = tryWithoutOtp.data.details?.debugOtp;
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
  const otpFresh = r3.data.details?.debugOtp;
  const r4 = await freshClient.post('/api/auth/register', { name: 'Nguoi Moi', email: freshEmail, password: 'matkhau123', otp: otpFresh });
  check('kich hoat OTP -> 201', r4.status === 201, r4.data);
  const freshRow = await prisma.user.findUnique({ where: { email: freshEmail } });
  check('isGuest = false ngay tu dau', freshRow.isGuest === false, freshRow);
}

main()
  .then(() => process.exit(summary() ? 0 : 1))
  .catch((e) => { console.error('\nTEST CRASH:', e); process.exit(2); })
  .finally(() => prisma.$disconnect());
