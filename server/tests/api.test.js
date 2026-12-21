// Test tich hop: chay that qua HTTP voi Postgres that
const { Client, check, section, summary } = require('./helpers');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const uniq = Date.now();
const userA = { name: 'Nguyen Van A', email: 'a' + uniq + '@test.com', password: 'matkhau123', phone: '0900000001' };
const userB = { name: 'Tran Thi B', email: 'b' + uniq + '@test.com', password: 'matkhau456' };

const ADDRESS = { name: 'Nguyen Van A', phone: '0900000001', street: '12 Le Loi', city: 'Ho Chi Minh', district: 'Q1', ward: 'Ben Nghe' };

async function main() {
  const A = new Client('A');
  const B = new Client('B');
  const admin = new Client('admin');

  // ---------------- AUTH ----------------
  section('Auth');
  let r = await A.post('/api/auth/register', userA);
  check('register tra 201', r.status === 201, r.data);
  check('register KHONG tra token trong body', !JSON.stringify(r.data).includes('token'), r.data);
  check('register set httpOnly cookie token', A.cookies.has('token'));
  check('register set csrf_token cookie', A.cookies.has('csrf_token'));
  check('role mac dinh la user', r.data.user && r.data.user.role === 'user', r.data);

  r = await A.post('/api/auth/register', userA);
  check('register trung email -> 409', r.status === 409, r.data);

  r = await A.post('/api/auth/register', { ...userA, email: 'x' + uniq + '@t.com', password: '123', role: 'admin' });
  check('password ngan -> 422', r.status === 422, r.data);

  const A2 = new Client('A2');
  r = await A2.post('/api/auth/login', { email: userA.email, password: 'sai-mat-khau' });
  check('login sai mat khau -> 401', r.status === 401, r.data);
  r = await A2.post('/api/auth/login', { email: userA.email, password: userA.password });
  check('login dung -> 200', r.status === 200, r.data);

  r = await A.get('/api/auth/me');
  check('GET /me tra dung email', r.data.email === userA.email, r.data);
  check('/me KHONG lo password', !('password' in r.data), r.data);

  await B.post('/api/auth/register', userB);
  check('user B dang ky duoc', B.cookies.has('token'));

  // Leo thang quyen
  r = await A.get('/api/admin/dashboard');
  check('user thuong vao admin -> 403', r.status === 403, r.data);

  r = await admin.post('/api/auth/login', {
    email: process.env.ADMIN_SEED_EMAIL, password: process.env.ADMIN_SEED_PASSWORD,
  });
  check('admin login duoc', r.status === 200, r.data);
  r = await admin.get('/api/admin/dashboard');
  check('admin vao dashboard -> 200', r.status === 200, r.data);
  check('dashboard co totalRevenue', typeof r.data.totalRevenue === 'number', r.data);
  check('dashboard co ordersByStatus', !!r.data.ordersByStatus, r.data);

  // ---------------- PRODUCTS ----------------
  section('Products');
  r = await A.get('/api/products?limit=5');
  check('list tra 5 SP', r.data.products.length === 5, r.data.pagination);
  check('pagination.total = 220', r.data.pagination.total === 220, r.data.pagination);
  check('moi SP toi da 2 anh (hover)', r.data.products.every((p) => p.images.length <= 2));
  check('price la number', typeof r.data.products[0].price === 'number');
  check('co co isOnSale', 'isOnSale' in r.data.products[0]);

  r = await A.get('/api/products?gender=mens,womens&limit=50');
  check('filter nhieu gender', r.data.products.every((p) => ['mens', 'womens'].includes(p.gender)));

  r = await A.get('/api/products?minPrice=100&maxPrice=120&sort=price_asc&limit=50');
  const prices = r.data.products.map((p) => p.price);
  check('loc khoang gia', prices.every((p) => p >= 100 && p <= 120), prices.slice(0, 5));
  check('sort price_asc', prices.every((p, i) => i === 0 || prices[i - 1] <= p), prices.slice(0, 5));

  r = await A.get('/api/products?featured=true&limit=50');
  check('featured co ket qua', r.data.products.length > 0 && r.data.products.every((p) => p.featured));

  r = await A.get('/api/products?q=runner&limit=5');
  check('search q=runner', r.data.products.length > 0, r.data.pagination);

  r = await A.get('/api/products/filters/options');
  check('filter options co genders/materials/hues', !!(r.data.genders && r.data.materials && r.data.hues));
  check('filter options co priceRange', typeof r.data.priceRange.min === 'number', r.data.priceRange);

  r = await A.get('/api/products?limit=1');
  const handle = r.data.products[0].handle;
  r = await A.get('/api/products/' + handle);
  check('detail tra variants', Array.isArray(r.data.product.variants) && r.data.product.variants.length > 0);
  check('detail tra het anh', r.data.product.images.length >= 1);
  check('detail co 4 SP lien quan', r.data.relatedProducts.length === 4, r.data.relatedProducts.length);
  check('SP lien quan khong chua chinh no', r.data.relatedProducts.every((p) => p.handle !== handle));

  r = await A.get('/api/products/khong-co-that-dau');
  check('handle sai -> 404', r.status === 404, r.data);

  r = await A.get('/api/categories');
  check('categories co du lieu', r.data.categories.length > 0);
  check('category co _count.products', typeof r.data.categories[0]._count.products === 'number');

  await runCart(A, B, admin);
}

// Lay 1 SP co du hang o 1 size cu the
async function pickInStock(minStock = 5) {
  const v = await prisma.productVariant.findFirst({
    where: { stock: { gte: minStock }, product: { isActive: true } },
    include: { product: { select: { id: true, handle: true, title: true, price: true } } },
    orderBy: { id: 'asc' },
  });
  return v;
}

async function runCart(A, B, admin) {
  // ---------------- CART ----------------
  section('Cart');
  const v1 = await pickInStock(10);

  let r = await new Client('guest').get('/api/cart');
  check('guest goi /api/cart -> 401', r.status === 401, r.data);

  r = await A.post('/api/cart/add', { productId: v1.productId, size: v1.size, quantity: 2 });
  check('them vao gio -> 201', r.status === 201, r.data);
  check('itemCount = 2', r.data.itemCount === 2, r.data);
  check('subtotal dung', r.data.subtotal === Number(v1.product.price) * 2, { got: r.data.subtotal });

  r = await A.post('/api/cart/add', { productId: v1.productId, size: v1.size, quantity: 1 });
  check('them cung SP+size -> cong don, khong tao dong moi', r.data.items.length === 1 && r.data.items[0].quantity === 3, r.data.items);

  r = await A.post('/api/cart/add', { productId: v1.productId, size: v1.size, quantity: 9999 });
  check('quantity phi ly (9999) -> 422 chan o tang validate', r.status === 422 && r.data.code === 'VALIDATION_ERROR', r.data);

  r = await A.post('/api/cart/add', { productId: v1.productId, size: v1.size, quantity: 99 });
  check('quantity hop le nhung vuot kho -> 400 OUT_OF_STOCK', r.status === 400 && r.data.code === 'OUT_OF_STOCK', r.data);

  r = await A.post('/api/cart/add', { productId: v1.productId, size: 'SIZE-KHONG-CO', quantity: 1 });
  check('size khong ton tai -> 400 NO_VARIANT', r.status === 400 && r.data.code === 'NO_VARIANT', r.data);

  r = await A.post('/api/cart/add', { productId: 999999, size: '9', quantity: 1 });
  check('SP khong ton tai -> 404', r.status === 404, r.data);

  r = await A.get('/api/cart');
  const cartItemId = r.data.items[0].cartItemId;
  check('gio hang co shippingFee', typeof r.data.shippingFee === 'number', r.data);
  check('moi dong co stock + available', 'stock' in r.data.items[0] && 'available' in r.data.items[0]);

  // Chan sua gio nguoi khac
  r = await B.put('/api/cart/update', { cartItemId, quantity: 1 });
  check('user B sua gio cua user A -> 404', r.status === 404, r.data);
  r = await B.del('/api/cart/remove/' + cartItemId);
  check('user B xoa gio cua user A -> 404', r.status === 404, r.data);

  r = await A.put('/api/cart/update', { cartItemId, quantity: 1 });
  check('cap nhat so luong = 1', r.data.items[0].quantity === 1, r.data.items);

  r = await A.put('/api/cart/update', { cartItemId, quantity: 0 });
  check('quantity=0 -> xoa khoi gio', r.data.items.length === 0, r.data.items);

  // ---------------- MERGE GUEST CART ----------------
  section('Merge guest cart');
  const v2 = await pickInStock(8);
  const v3 = await prisma.productVariant.findFirst({
    where: { stock: { gte: 3 }, product: { isActive: true }, NOT: { id: v2.id } },
    orderBy: { id: 'desc' },
  });

  r = await A.post('/api/cart/merge', {
    items: [
      { productId: v2.productId, size: v2.size, quantity: 2 },
      { productId: v3.productId, size: v3.size, quantity: 1 },
    ],
  });
  check('merge 2 mon -> 200', r.status === 200, r.data);
  check('merge dung so dong', r.data.items.length === 2, r.data.items.map((i) => i.productId));
  check('merge khong bo qua mon nao', r.data.skipped.length === 0, r.data.skipped);

  r = await A.post('/api/cart/merge', { items: [{ productId: v2.productId, size: v2.size, quantity: 1 }] });
  const line = r.data.items.find((i) => i.productId === v2.productId && i.size === v2.size);
  check('merge lai -> cong don quantity', line.quantity === 3, r.data.items);

  r = await A.post('/api/cart/merge', { items: [{ productId: v2.productId, size: v2.size, quantity: 99 }] });
  check('merge vuot ton kho -> cat bot, bao skipped', r.status === 200 && r.data.skipped.length === 1, r.data.skipped);
  check('merge cat xuong dung bang ton kho', r.data.items.find((i) => i.productId === v2.productId && i.size === v2.size).quantity === v2.stock, { stock: v2.stock });

  await A.del('/api/cart/clear');
  r = await A.get('/api/cart');
  check('clear cart -> gio rong', r.data.items.length === 0 && r.data.itemCount === 0, r.data);

  await runOrder(A, B, admin);
}

async function runOrder(A, B, admin) {
  // ---------------- COUPON VALIDATE ----------------
  section('Coupon validate');
  let r = await A.post('/api/coupons/validate', { code: 'SALE20', cartTotal: 200 });
  check('SALE20 tren don 200 -> giam 40', r.data.valid === true && r.data.discount === 40, r.data);

  r = await A.post('/api/coupons/validate', { code: 'sale20', cartTotal: 500 });
  check('ma viet thuong van nhan, cap maxDiscount 50', r.data.discount === 50, r.data);

  r = await A.post('/api/coupons/validate', { code: 'SALE20', cartTotal: 50 });
  check('don duoi minOrderAmount -> MIN_ORDER_NOT_MET', r.data.code === 'MIN_ORDER_NOT_MET', r.data);

  r = await A.post('/api/coupons/validate', { code: 'EXPIRED10', cartTotal: 200 });
  check('ma het han -> COUPON_EXPIRED', r.data.code === 'COUPON_EXPIRED', r.data);

  r = await A.post('/api/coupons/validate', { code: 'KHONGCO', cartTotal: 200 });
  check('ma khong ton tai -> INVALID_COUPON', r.data.code === 'INVALID_COUPON', r.data);

  r = await new Client('guest').post('/api/coupons/validate', { code: 'SALE20', cartTotal: 200 });
  check('guest van validate duoc coupon (optionalAuth)', r.data.valid === true, r.data);

  // ---------------- DAT HANG ----------------
  section('Dat hang');
  const v = await pickInStock(20);
  const stockBefore = v.stock;
  const unitPrice = Number(v.product.price);

  await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 3 });

  r = await A.post('/api/orders', { shippingAddress: { name: 'A' }, paymentMethod: 'cod' });
  check('thieu truong dia chi -> 422', r.status === 422, r.data);

  r = await A.post('/api/orders', { shippingAddress: ADDRESS, paymentMethod: 'cod', note: 'Giao buoi sang' });
  check('dat hang -> 201', r.status === 201, r.data);
  const order = r.data.order;
  check('orderNumber dung dinh dang ORD-YYYYMMDD-xxxxxx', /^ORD-\d{8}-\d{6}$/.test(order.orderNumber), order.orderNumber);
  check('status = pending', order.status === 'pending', order.status);
  check('subtotal dung', order.subtotal === unitPrice * 3, { got: order.subtotal, want: unitPrice * 3 });
  check('subtotal >= 75 -> mien phi ship', order.subtotal >= 75 ? order.shippingFee === 0 : order.shippingFee === 5, order);
  check('total = subtotal + ship - discount', order.total === order.subtotal + order.shippingFee - order.discount, order);
  check('order item luu snapshot ten SP', order.items[0].productTitle === v.product.title, order.items[0]);
  check('order item luu snapshot anh', typeof order.items[0].productImage === 'string' && order.items[0].productImage.length > 0);
  check('order item luu snapshot gia', order.items[0].price === unitPrice, order.items[0]);
  check('shippingAddress duoc parse ve object', order.shippingAddress.city === 'Ho Chi Minh', order.shippingAddress);

  const afterOrder = await prisma.productVariant.findUnique({ where: { id: v.id } });
  check('ton kho bi tru dung 3', afterOrder.stock === stockBefore - 3, { before: stockBefore, after: afterOrder.stock });

  r = await A.get('/api/cart');
  check('dat hang xong -> gio hang duoc don sach', r.data.items.length === 0, r.data.items);

  r = await A.post('/api/orders', { shippingAddress: ADDRESS });
  check('dat hang khi gio rong -> 400 EMPTY_CART', r.status === 400 && r.data.code === 'EMPTY_CART', r.data);

  // Xem don
  r = await A.get('/api/orders');
  check('danh sach don cua minh', r.data.orders.length >= 1, r.data.pagination);
  r = await A.get('/api/orders/' + order.id);
  check('xem chi tiet don cua minh -> 200', r.status === 200, r.data);
  r = await B.get('/api/orders/' + order.id);
  check('user B xem don cua user A -> 404', r.status === 404, r.data);

  // Huy don -> hoan kho
  r = await A.put('/api/orders/' + order.id + '/cancel');
  check('huy don pending -> 200', r.status === 200 && r.data.order.status === 'cancelled', r.data);
  const afterCancel = await prisma.productVariant.findUnique({ where: { id: v.id } });
  check('huy don -> hoan lai dung ton kho', afterCancel.stock === stockBefore, { before: stockBefore, after: afterCancel.stock });

  r = await A.put('/api/orders/' + order.id + '/cancel');
  check('huy don da cancelled -> 400', r.status === 400 && r.data.code === 'ORDER_NOT_CANCELLABLE', r.data);

  await runRace(A, B, admin);
}

async function runRace(A, B, admin) {
  // ============ RACE 1: 2 nguoi cung mua doi cuoi cung ============
  section('Race condition: doi giay cuoi cung');
  const v = await pickInStock(1);
  await prisma.productVariant.update({ where: { id: v.id }, data: { stock: 1 } });

  await A.del('/api/cart/clear');
  await B.del('/api/cart/clear');
  await A.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });
  await B.post('/api/cart/add', { productId: v.productId, size: v.size, quantity: 1 });

  const [ra, rb] = await Promise.all([
    A.post('/api/orders', { shippingAddress: ADDRESS }),
    B.post('/api/orders', { shippingAddress: ADDRESS }),
  ]);

  const oks = [ra, rb].filter((x) => x.status === 201);
  const errs = [ra, rb].filter((x) => x.status !== 201);
  check('dung 1 don thanh cong', oks.length === 1, { a: ra.status, b: rb.status });
  check('don con lai bi tu choi', errs.length === 1 && errs[0].status === 400, errs.map((e) => e.data));
  check('loi la OUT_OF_STOCK', errs.length === 1 && errs[0].data.code === 'OUT_OF_STOCK', errs.map((e) => e.data));

  const finalStock = await prisma.productVariant.findUnique({ where: { id: v.id } });
  check('ton kho ve 0, KHONG am', finalStock.stock === 0, { stock: finalStock.stock });

  const orderCount = await prisma.orderItem.count({
    where: { productId: v.productId, size: v.size, order: { status: { not: 'cancelled' } } },
  });
  check('chi co 1 don giu mon nay', orderCount === 1, { orderCount });

  // ============ RACE 2: bam nut dat hang 2 lan ============
  section('Race condition: double-submit nut dat hang');
  const v2 = await pickInStock(10);
  await A.del('/api/cart/clear');
  await A.post('/api/cart/add', { productId: v2.productId, size: v2.size, quantity: 2 });
  const stockBefore2 = (await prisma.productVariant.findUnique({ where: { id: v2.id } })).stock;

  const [d1, d2] = await Promise.all([
    A.post('/api/orders', { shippingAddress: ADDRESS }),
    A.post('/api/orders', { shippingAddress: ADDRESS }),
  ]);
  const dOks = [d1, d2].filter((x) => x.status === 201);
  check('1 gio hang chi tao ra 1 don', dOks.length === 1, { d1: d1.status, d2: d2.status, e1: d1.data, e2: d2.data });

  const stockAfter2 = (await prisma.productVariant.findUnique({ where: { id: v2.id } })).stock;
  check('chi tru kho 1 lan (khong tru doi)', stockAfter2 === stockBefore2 - 2, { before: stockBefore2, after: stockAfter2 });

  // ============ RACE 3: coupon chi con 1 luot, 2 nguoi cung dung ============
  section('Race condition: coupon con 1 luot');
  const now = new Date();
  await prisma.coupon.deleteMany({ where: { code: 'RACE1' } });
  await prisma.coupon.create({
    data: {
      code: 'RACE1', type: 'fixed', value: 10, minOrderAmount: 0, usageLimit: 1, usagePerUser: 1,
      startDate: new Date(now.getTime() - 86400000), endDate: new Date(now.getTime() + 86400000), isActive: true,
    },
  });

  const v3 = await pickInStock(20);
  await A.del('/api/cart/clear');
  await B.del('/api/cart/clear');
  await A.post('/api/cart/add', { productId: v3.productId, size: v3.size, quantity: 1 });
  await B.post('/api/cart/add', { productId: v3.productId, size: v3.size, quantity: 1 });

  const [ca, cb] = await Promise.all([
    A.post('/api/orders', { shippingAddress: ADDRESS, couponCode: 'RACE1' }),
    B.post('/api/orders', { shippingAddress: ADDRESS, couponCode: 'RACE1' }),
  ]);

  const withCoupon = [ca, cb].filter((x) => x.status === 201 && x.data.order.couponCode === 'RACE1');
  check('dung 1 don dung duoc coupon', withCoupon.length === 1, { a: ca.status, b: cb.status, ea: ca.data, eb: cb.data });

  const raceCoupon = await prisma.coupon.findUnique({ where: { code: 'RACE1' } });
  check('usedCount = 1, KHONG vuot usageLimit', raceCoupon.usedCount === 1, { usedCount: raceCoupon.usedCount });

  const usageRows = await prisma.couponUsage.count({ where: { couponId: raceCoupon.id } });
  check('chi 1 dong CouponUsage', usageRows === 1, { usageRows });

  // ============ Coupon per-user limit ============
  section('Coupon gioi han moi nguoi 1 lan');
  await prisma.coupon.deleteMany({ where: { code: 'PERUSER1' } });
  await prisma.coupon.create({
    data: {
      code: 'PERUSER1', type: 'fixed', value: 5, minOrderAmount: 0, usageLimit: 100, usagePerUser: 1,
      startDate: new Date(now.getTime() - 86400000), endDate: new Date(now.getTime() + 86400000), isActive: true,
    },
  });

  const v4 = await pickInStock(20);
  await A.del('/api/cart/clear');
  await A.post('/api/cart/add', { productId: v4.productId, size: v4.size, quantity: 1 });
  let r = await A.post('/api/orders', { shippingAddress: ADDRESS, couponCode: 'PERUSER1' });
  check('lan 1 dung coupon -> OK', r.status === 201 && r.data.order.discount === 5, r.data);

  r = await A.post('/api/coupons/validate', { code: 'PERUSER1', cartTotal: 200 });
  check('validate lan 2 -> bao da dung roi', r.data.code === 'COUPON_PER_USER_LIMIT', r.data);

  await A.post('/api/cart/add', { productId: v4.productId, size: v4.size, quantity: 1 });
  r = await A.post('/api/orders', { shippingAddress: ADDRESS, couponCode: 'PERUSER1' });
  check('dat don lan 2 voi cung coupon -> 400', r.status === 400 && r.data.code === 'COUPON_PER_USER_LIMIT', r.data);

  const c2 = await prisma.coupon.findUnique({ where: { code: 'PERUSER1' } });
  check('don bi tu choi -> usedCount KHONG tang (rollback)', c2.usedCount === 1, { usedCount: c2.usedCount });

  await runReviewAdmin(A, B, admin);
}

async function runReviewAdmin(A, B, admin) {
  // ---------------- REVIEWS ----------------
  section('Reviews');
  const p = await prisma.product.findFirst({ where: { isActive: true, reviewCount: 0 }, orderBy: { id: 'asc' } });

  // [SECURITY] Chua mua va nhan hang -> phai bi chan
  let r = await A.post('/api/reviews', { productId: p.id, rating: 5, comment: 'Chua mua ma danh gia' });
  check('chua mua hoac chua nhan hang phai bi chan -> 403', r.status === 403 && r.data.code === 'PURCHASE_REQUIRED', r.data);

  // Tao don hang da giao (delivered) de thoa man dieu kien verified purchase cho A va B
  const dbUserA = await prisma.user.findUnique({ where: { email: userA.email } });
  const dbUserB = await prisma.user.findUnique({ where: { email: userB.email } });
  await prisma.order.create({
    data: {
      userId: dbUserA.id,
      orderNumber: 'REV-A-' + uniq,
      status: 'delivered',
      subtotal: 100,
      total: 100,
      shippingAddress: JSON.stringify(ADDRESS),
      items: { create: [{ productId: p.id, productTitle: p.title, size: '9', quantity: 1, price: 100 }] },
    },
  });
  await prisma.order.create({
    data: {
      userId: dbUserB.id,
      orderNumber: 'REV-B-' + uniq,
      status: 'delivered',
      subtotal: 100,
      total: 100,
      shippingAddress: JSON.stringify(ADDRESS),
      items: { create: [{ productId: p.id, productTitle: p.title, size: '9', quantity: 1, price: 100 }] },
    },
  });

  r = await A.post('/api/reviews', { productId: p.id, rating: 5, comment: 'Giay rat em chan' });
  check('tao review -> 201', r.status === 201, r.data);
  check('review khong lo email nguoi danh gia', !JSON.stringify(r.data.review).includes('@'), r.data.review);

  r = await A.post('/api/reviews', { productId: p.id, rating: 4 });
  check('review lan 2 cung SP -> 409', r.status === 409 && r.data.code === 'ALREADY_REVIEWED', r.data);

  r = await B.post('/api/reviews', { productId: p.id, rating: 4, comment: 'Tam duoc' });
  check('nguoi khac van review duoc', r.status === 201, r.data);

  const pAfter = await prisma.product.findUnique({ where: { id: p.id } });
  check('product.rating tinh lai = 4.5', Number(pAfter.rating) === 4.5, { rating: String(pAfter.rating) });
  check('product.reviewCount = 2', pAfter.reviewCount === 2, { reviewCount: pAfter.reviewCount });

  r = await A.get('/api/reviews/' + p.id);
  check('list review tra averageRating', r.data.averageRating === 4.5, r.data);
  check('list review tra ratingBreakdown', r.data.ratingBreakdown['5'] === 1 && r.data.ratingBreakdown['4'] === 1, r.data.ratingBreakdown);

  r = await A.post('/api/reviews', { productId: p.id, rating: 9 });
  check('rating ngoai 1-5 -> 422', r.status === 422, r.data);

  // ---------------- ADMIN: PRODUCTS ----------------
  section('Admin - san pham');
  r = await admin.post('/api/admin/products', {
    title: 'Giay Test Admin', price: 99.5, gender: 'unisex',
    variants: [{ size: '9', stock: 5 }, { size: '10', stock: 0 }],
    imageUrls: ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg'],
  });
  check('admin tao SP -> 201', r.status === 201, r.data);
  const newProduct = r.data.product;
  check('handle tu sinh tu title', newProduct.handle === 'giay-test-admin', newProduct.handle);
  check('tao dung 2 variants', newProduct.variants.length === 2, newProduct.variants);
  check('tao dung 2 anh', newProduct.images.length === 2, newProduct.images);

  r = await admin.post('/api/admin/products', { title: 'Giay Test Admin', price: 50, gender: 'unisex' });
  check('trung title -> handle them hau to', r.data.product.handle === 'giay-test-admin-2', r.data.product.handle);
  const dupId = r.data.product.id;

  r = await admin.put('/api/admin/products/' + newProduct.id, { price: 80, compareAtPrice: 100 });
  check('bat sale -> isOnSale = true', r.data.product.isOnSale === true, r.data.product);
  check('discountPercent = 20', r.data.product.discountPercent === 20, r.data.product);

  r = await admin.put('/api/admin/products/' + newProduct.id + '/stock', { variants: [{ size: '9', stock: 42 }] });
  check('cap nhat ton kho', r.data.product.variants.find((v) => v.size === '9').stock === 42, r.data.product.variants);

  await A.post('/api/cart/add', { productId: newProduct.id, size: '9', quantity: 1 });
  r = await admin.del('/api/admin/products/' + newProduct.id);
  check('xoa SP -> 200', r.status === 200, r.data);
  check('soft delete: isActive = false', r.data.product.isActive === false, r.data.product);
  const stillThere = await prisma.product.findUnique({ where: { id: newProduct.id } });
  check('SP van con trong DB (khong xoa cung)', !!stillThere);

  r = await A.get('/api/products/' + newProduct.handle);
  check('SP da xoa -> khach khong xem duoc (404)', r.status === 404, r.data);
  r = await A.get('/api/cart');
  check('SP da xoa -> bi don khoi gio hang', !r.data.items.some((i) => i.productId === newProduct.id), r.data.items);

  r = await admin.get('/api/admin/products?isActive=false');
  check('admin van thay SP da xoa', r.data.products.some((x) => x.id === newProduct.id), r.data.pagination);

  r = await admin.put('/api/admin/products/' + newProduct.id, { isActive: true });
  check('Resume restores product', r.data.product?.isActive === true, r.data);
  r = await A.get('/api/products/' + newProduct.handle);
  check('Resumed product is visible', r.status === 200);
  r = await admin.del('/api/admin/products/' + newProduct.id + '/permanent');
  check('Permanent delete returns 204', r.status === 204);
  check('Product removed from DB', !(await prisma.product.findUnique({ where: { id: newProduct.id } })));

  await runAdminOrders(A, B, admin, dupId);
}

async function runAdminOrders(A, B, admin, dupId) {
  section('Admin - don hang & coupon');

  const pendingOrder = await prisma.order.findFirst({ where: { status: 'pending' }, orderBy: { id: 'desc' } });
  let r = await admin.put('/api/admin/orders/' + pendingOrder.id + '/status', { status: 'delivered' });
  check('nhay coc pending -> delivered bi chan', r.status === 400 && r.data.code === 'INVALID_TRANSITION', r.data);

  r = await admin.put('/api/admin/orders/' + pendingOrder.id + '/status', { status: 'confirmed' });
  check('pending -> confirmed OK', r.status === 200 && r.data.order.status === 'confirmed', r.data);
  r = await admin.put('/api/admin/orders/' + pendingOrder.id + '/status', { status: 'shipping' });
  check('confirmed -> shipping OK', r.data.order.status === 'shipping', r.data);
  r = await admin.put('/api/admin/orders/' + pendingOrder.id + '/status', { status: 'delivered' });
  check('shipping -> delivered OK', r.data.order.status === 'delivered', r.data);
  r = await admin.put('/api/admin/orders/' + pendingOrder.id + '/status', { status: 'cancelled' });
  check('delivered -> cancelled bi chan', r.status === 400, r.data);

  // Admin huy don -> hoan kho
  const p2 = await pickInStock(10);
  await A.del('/api/cart/clear');
  await A.post('/api/cart/add', { productId: p2.productId, size: p2.size, quantity: 2 });
  r = await A.post('/api/orders', { shippingAddress: ADDRESS });
  const toCancel = r.data.order;
  const before = (await prisma.productVariant.findUnique({ where: { id: p2.id } })).stock;
  r = await admin.put('/api/admin/orders/' + toCancel.id + '/status', { status: 'cancelled' });
  check('admin huy don -> 200', r.status === 200, r.data);
  const after = (await prisma.productVariant.findUnique({ where: { id: p2.id } })).stock;
  check('admin huy don -> hoan lai ton kho', after === before + 2, { before, after });

  // Coupon CRUD
  r = await admin.post('/api/admin/coupons', {
    code: 'newcode10', type: 'percent', value: 10,
    startDate: new Date().toISOString(), endDate: new Date(Date.now() + 86400000).toISOString(),
  });
  check('tao coupon -> 201, code tu viet hoa', r.status === 201 && r.data.coupon.code === 'NEWCODE10', r.data);
  const couponId = r.data.coupon.id;

  r = await admin.post('/api/admin/coupons', {
    code: 'NEWCODE10', type: 'percent', value: 10,
    startDate: new Date().toISOString(), endDate: new Date(Date.now() + 86400000).toISOString(),
  });
  check('trung code -> 409', r.status === 409, r.data);

  r = await admin.post('/api/admin/coupons', {
    code: 'BADDATE', type: 'percent', value: 10,
    startDate: new Date(Date.now() + 86400000).toISOString(), endDate: new Date().toISOString(),
  });
  check('endDate truoc startDate -> 422', r.status === 422, r.data);

  r = await admin.put('/api/admin/coupons/' + couponId, { value: 25 });
  check('sua coupon', r.data.coupon.value === 25, r.data);
  r = await admin.del('/api/admin/coupons/' + couponId);
  check('xoa coupon chua ai dung -> xoa han', r.status === 200, r.data);

  const usedCoupon = await prisma.coupon.findUnique({ where: { code: 'PERUSER1' } });
  r = await admin.del('/api/admin/coupons/' + usedCoupon.id);
  check('xoa coupon da co nguoi dung -> chi tat', r.data.coupon && r.data.coupon.isActive === false, r.data);

  r = await admin.get('/api/admin/users');
  check('danh sach khach hang', r.data.users.length >= 2, r.data.pagination);
  check('KHONG lo password', !JSON.stringify(r.data.users).includes('password'), r.data.users[0]);
  check('co orderCount', typeof r.data.users[0].orderCount === 'number', r.data.users[0]);

  // ---------------- LOGOUT ----------------
  section('Logout');
  r = await A.post('/api/auth/logout');
  check('logout -> 200', r.status === 200, r.data);
  check('cookie token bi xoa', !A.cookies.has('token'), [...A.cookies.keys()]);
  check('cookie csrf_token bi xoa', !A.cookies.has('csrf_token'), [...A.cookies.keys()]);
  r = await A.get('/api/auth/me');
  check('sau logout goi /me -> 401', r.status === 401, r.data);

  await prisma.product.deleteMany({ where: { id: dupId } });
}

main()
  .then(() => process.exit(summary() ? 0 : 1))
  .catch((e) => { console.error('\nTEST CRASH:', e); process.exit(2); })
  .finally(() => prisma.$disconnect());
