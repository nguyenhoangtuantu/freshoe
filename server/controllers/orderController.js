// server/controllers/orderController.js
// [FIX 3.5 / v3.0 TX-1 / v3.1 FIX A+F] Tao don hang atomic:
//   - Tru ton kho bang updateMany WHERE stock >= quantity (chan race condition)
//   - Tru luot coupon tong + per-user atomic
//   - isolationLevel Serializable + retry khi conflict
const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { D, round2, shippingFeeFor } = require('../utils/money');
const { checkCouponRules } = require('../utils/coupon');
const { orderSummary, orderFull } = require('../utils/serializers');
const { hasRetryablePgCode } = require('../utils/pgErrors');
const { verifyCaptcha } = require('../utils/captcha');
const { generateAndSaveMagicLink, verifyMagicLink } = require('../utils/otp');

// Voi isolationLevel Serializable, nhieu don cung tranh 1 dong ton kho se bi Postgres
// abort bot (loi 40001 -> Prisma P2034). Do la co che binh thuong, khong phai loi du lieu.
// Retry du nhieu de nguoi thua cuoc nhan dung thong bao "het hang", chu khong phai "he thong ban".
const MAX_TX_RETRIES = 6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Backoff luy thua + jitter: tranh ca dam cung retry lai dung mot thoi diem roi lai dam nhau
function backoffDelay(attempt) {
  const base = Math.min(30 * Math.pow(2, attempt - 1), 400);
  return base + Math.floor(Math.random() * base);
}

// [v3.1 FIX F] ORD-YYYYMMDD-XXXXXX
function generateOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(Math.random() * 900000 + 100000); // 6 chu so
  return 'ORD-' + date + '-' + rand;
}

const ORDER_INCLUDE = {
  items: {
    orderBy: { id: 'asc' },
    include: { product: { select: { handle: true } } },
  },
};

const CART_FOR_ORDER_INCLUDE = {
  items: {
    orderBy: { id: 'asc' },
    include: {
      product: {
        select: {
          id: true,
          title: true,
          price: true,
          isActive: true,
          images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
          variants: { select: { id: true, size: true, stock: true } },
        },
      },
    },
  },
};

// [FIX] Prisma 5.22 CHI bap P2034 cho mot so pattern write-conflict cu the.
// Deadlock (40P01) tu Postgres bi Prisma boc thanh PrismaClientUnknownRequestError
// (khong phai KnownRequestError) — kiem chung qua log that tren Supabase, xem tests/README.md.
// Neu chi check instanceof KnownRequestError + code P2034 thi deadlock se KHONG duoc retry,
// loi tho lo ra ngoai thanh 500 thay vi OUT_OF_STOCK/thong bao dung.
function isRetryable(err, attempt) {
  if (attempt >= MAX_TX_RETRIES) return false;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2034') return true;
    // P2002 tren orderNumber -> trung ma don, sinh ma moi roi thu lai
    if (err.code === 'P2002') {
      const target = err.meta && err.meta.target;
      const asText = Array.isArray(target) ? target.join(',') : String(target || '');
      return asText.includes('orderNumber');
    }
    return false;
  }

  // PrismaClientUnknownRequestError (hoac bat ky loi nao khac) boc mot Postgres error
  // co SQLSTATE retryable -> van retry duoc, du Prisma khong gan code rieng.
  return hasRetryablePgCode(err);
}

// [GUEST CHECKOUT] Doc thong tin can thiet cho 1 danh sach {productId, size, quantity} BEN TRONG tx,
// tra ve dung shape ma buoc tinh tien/tao don ben duoi can (giong het item.product cua cart.items).
async function loadGuestItems(tx, guestItems) {
  const items = [];
  for (const gi of guestItems) {
    const product = await tx.product.findUnique({
      where: { id: gi.productId },
      select: {
        id: true,
        title: true,
        price: true,
        isActive: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
        variants: { select: { id: true, size: true, stock: true } },
      },
    });
    if (!product) throw ApiError.notFound('San pham khong ton tai', 'PRODUCT_NOT_FOUND');
    items.push({ productId: gi.productId, size: gi.size, quantity: gi.quantity, product });
  }
  return items;
}

// Toan bo viec tao don nam gon trong 1 transaction.
// Doc lai gio hang + coupon BEN TRONG tx (khong dung du lieu doc truoc do) de tranh dung so lieu cu.
//
// [GUEST CHECKOUT] Neu co `guestItems` (mang {productId,size,quantity} tu request cua khach vang lai),
// dung no thay vi doc gio hang tu DB — khach khong co Cart rieng, gio hang cua ho nam o localStorage
// phia FE va duoc gui thang len trong body. Tu doan tru kho tro di, logic GIONG HET nhau cho ca 2 duong.
async function createOrderTransaction({
  userId,
  orderNumber,
  shippingAddress,
  paymentMethod,
  couponCode,
  note,
  guestItems,
}) {
  return prisma.$transaction(
    async (tx) => {
      let items;
      let cartIdToClear = null;

      if (guestItems) {
        items = await loadGuestItems(tx, guestItems);
        if (items.length === 0) throw ApiError.badRequest('Gio hang dang trong', 'EMPTY_CART');
      } else {
        const cart = await tx.cart.findUnique({
          where: { userId },
          include: CART_FOR_ORDER_INCLUDE,
        });
        if (!cart || cart.items.length === 0) {
          throw ApiError.badRequest('Gio hang dang trong', 'EMPTY_CART');
        }
        items = cart.items;
        cartIdToClear = cart.id;
      }

      // ---------- 1. Tru ton kho ATOMIC ----------
      let subtotal = D(0);

      for (const item of items) {
        const product = item.product;

        if (!product.isActive) {
          throw ApiError.badRequest(product.title + ' da ngung ban', 'PRODUCT_INACTIVE');
        }

        const variant = product.variants.find((v) => v.size === item.size);
        if (!variant) {
          throw ApiError.badRequest(product.title + ' khong con size ' + item.size, 'NO_VARIANT');
        }

        // Check + tru trong CUNG 1 lenh SQL -> khong co khe ho race condition
        const result = await tx.productVariant.updateMany({
          where: { id: variant.id, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });

        // Khong update duoc dong nao => het hang => rollback toan bo transaction
        if (result.count === 0) {
          throw ApiError.badRequest(
            product.title + ' size ' + item.size + ' khong du hang',
            'OUT_OF_STOCK'
          );
        }

        subtotal = subtotal.add(D(product.price).mul(item.quantity));
      }

      subtotal = round2(subtotal);

      // ---------- 2. Coupon: validate + tru luot ATOMIC ----------
      let discount = D(0);
      let appliedCode = null;

      if (couponCode) {
        // Doc lai coupon trong tx — khong xai ban da doc o buoc validate truoc do
        const coupon = await tx.coupon.findUnique({ where: { code: couponCode } });

        const check = checkCouponRules(coupon, subtotal);
        if (!check.ok) throw ApiError.badRequest(check.message, check.code);

        // [SECURITY: COUPON HARVESTING DEFENSE]
        // Khach vang lai khong co dinh danh xac thuc (de dung email ao de vet can ma).
        // Ma giam gia co gioi han per-user (usagePerUser) BAT BUOC phai dang nhap tai khoan that.
        const orderUser = await tx.user.findUnique({ where: { id: userId } });
        if (orderUser?.isGuest) {
          throw ApiError.badRequest(
            'Ma giam gia nay yeu cau dang nhap tai khoan de su dung',
            'COUPON_REQUIRES_LOGIN'
          );
        }

        // 2a. Kiem tra luot per-user truoc [v3.1 FIX A]
        if (coupon.usagePerUser < 1) {
          throw ApiError.badRequest('Ma nay khong con luot cho ban', 'COUPON_PER_USER_LIMIT');
        }

        const existingUsage = await tx.couponUsage.findUnique({
          where: { couponId_userId: { couponId: coupon.id, userId } },
        });

        if (existingUsage && existingUsage.usedCount >= coupon.usagePerUser) {
          throw ApiError.badRequest('Ban da dung het luot cua ma nay', 'COUPON_PER_USER_LIMIT');
        }

        // [SECURITY: MULTI-ACCOUNT PHONE DEDUPLICATION DEFENSE]
        // Chan truong hop tao nhieu tai khoan email khac nhau nhung giao ve cung 1 so dien thoai
        const phone = shippingAddress?.phone ? String(shippingAddress.phone).trim() : null;
        if (phone) {
          const usedByPhoneCount = await tx.order.count({
            where: {
              couponCode: coupon.code,
              status: { not: 'cancelled' },
              shippingAddress: { contains: phone },
            },
          });
          if (usedByPhoneCount >= coupon.usagePerUser) {
            throw ApiError.badRequest(
              'So dien thoai nhan hang nay da su dung het luot ma giam gia',
              'COUPON_PER_PHONE_LIMIT'
            );
          }
        }

        // 2b. Tru tong luot — atomic: chi tru duoc khi usedCount van con duoi han muc
        const couponResult = await tx.coupon.updateMany({
          where: { id: coupon.id, usedCount: { lt: coupon.usageLimit } },
          data: { usedCount: { increment: 1 } },
        });
        if (couponResult.count === 0) {
          throw ApiError.badRequest('Ma giam gia da het luot su dung', 'COUPON_EXHAUSTED');
        }

        // 2c. Ghi nhan luot dung per-user — atomic
        if (existingUsage) {
          const perUserResult = await tx.couponUsage.updateMany({
            where: {
              couponId: coupon.id,
              userId,
              usedCount: { lt: coupon.usagePerUser },
            },
            data: { usedCount: { increment: 1 } },
          });
          if (perUserResult.count === 0) {
            throw ApiError.badRequest('Ban da dung het luot cua ma nay', 'COUPON_PER_USER_LIMIT');
          }
        } else {
          try {
            await tx.couponUsage.create({
              data: { couponId: coupon.id, userId, usedCount: 1 },
            });
          } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
              throw ApiError.badRequest('Ban da dung ma nay roi', 'COUPON_ALREADY_USED');
            }
            throw e;
          }
        }

        discount = check.discount;
        appliedCode = coupon.code;
      }

      // ---------- 3. Tinh tien ----------
      const shippingFee = shippingFeeFor(subtotal);
      const total = round2(subtotal.add(shippingFee).sub(discount));

      // ---------- 4. Tao don + snapshot tung dong ----------
      const order = await tx.order.create({
        data: {
          userId,
          orderNumber,
          status: 'pending',
          subtotal,
          shippingFee,
          discount,
          total,
          couponCode: appliedCode,
          paymentMethod,
          shippingAddress: JSON.stringify(shippingAddress),
          note: note || null,
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              productTitle: item.product.title, // snapshot ten
              productImage: item.product.images[0] ? item.product.images[0].url : '', // snapshot anh
              size: item.size,
              quantity: item.quantity,
              price: item.product.price, // snapshot gia luc dat
            })),
          },
        },
        include: ORDER_INCLUDE,
      });

      // ---------- 5. Don gio hang (chi ap dung cho nguoi dang nhap — khach khong co Cart trong DB) ----------
      if (cartIdToClear) {
        await tx.cartItem.deleteMany({ where: { cartId: cartIdToClear } });
      }

      return order;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable, // [v3.0 TX-1]
      maxWait: 5000,
      timeout: 15000,
    }
  );
}

// Loi tranh chap transaction (serialization failure 40001 hoac deadlock 40P01)
// — khong phai loi du lieu, chi la Postgres huy bot transaction do dung do.
function isConflictError(err) {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') return true;
  return hasRetryablePgCode(err); // bat ca truong hop Prisma boc thanh UnknownRequestError
}

// Sau khi het luot retry: doc lai danh sach {productId,size,quantity} xem co mon nao that su
// het hang khong. Neu co -> tra OUT_OF_STOCK (dung ly do). Neu khong -> giu nguyen loi tranh chap.
// Dung chung cho ca nguoi dang nhap (items lay tu cart) va khach (items co san tu request).
async function explainStockConflict(items, originalError) {
  try {
    for (const item of items) {
      const product = await prisma.product.findUnique({
        where: { id: item.productId },
        select: { title: true, isActive: true, variants: { where: { size: item.size }, select: { stock: true } } },
      });
      if (!product) continue; // khong ro nguyen nhan -> giu loi goc, khong doan bua

      if (!product.isActive) {
        return ApiError.badRequest(product.title + ' da ngung ban', 'PRODUCT_INACTIVE');
      }
      const variant = product.variants[0];
      if (!variant || variant.stock < item.quantity) {
        return ApiError.badRequest(product.title + ' size ' + item.size + ' khong du hang', 'OUT_OF_STOCK');
      }
    }
  } catch (e) {
    return originalError; // khong chan doan duoc thi tra loi goc
  }
  return originalError;
}

// Nguoi dang nhap: doc items tu Cart trong DB roi chan doan
async function explainConflict(userId, originalError) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    select: { items: { select: { productId: true, size: true, quantity: true } } },
  });
  if (!cart || cart.items.length === 0) return originalError;
  return explainStockConflict(cart.items, originalError);
}

// [GUEST CHECKOUT] Gop cac dong trung productId+size tu mang tho cua client (giong het
// logic dedupe trong cartController.mergeCart) va loc bo dong khong hop le.
function normalizeGuestItems(rawItems) {
  const merged = new Map();
  for (const raw of Array.isArray(rawItems) ? rawItems : []) {
    const productId = Number(raw.productId);
    const size = String(raw.size === undefined ? '' : raw.size);
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(productId) || !size) continue;
    if (!Number.isInteger(quantity) || quantity <= 0) continue;
    const key = productId + '::' + size;
    merged.set(key, (merged.get(key) || 0) + quantity);
  }
  return [...merged.entries()].map(([key, quantity]) => {
    const sep = key.indexOf('::');
    return { productId: Number(key.slice(0, sep)), size: key.slice(sep + 2), quantity };
  });
}

// [GUEST CHECKOUT] Tim User khach theo email, tao moi neu chua co.
// - Email da la tai khoan THAT (co mat khau) -> tu choi, bat ho dang nhap thay vi
//   am tham gan don vao tai khoan cua nguoi khac.
// - Email da tung la khach (isGuest=true) -> dung lai chinh User do, don moi se
//   tu gop vao chung lich su voi cac don khach truoc day cua email nay.
// - Email chua tung xuat hien -> tao User moi voi password=null, isGuest=true.
async function findOrCreateGuestUser({ name, email, phone }) {
  const normalizedEmail = String(email).toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (existing) {
    if (!existing.isGuest) {
      throw ApiError.conflict(
        'Email nay da co tai khoan. Vui long dang nhap de dat hang.',
        'EMAIL_HAS_ACCOUNT'
      );
    }
    return existing;
  }

  try {
    return await prisma.user.create({
      data: {
        name: String(name).trim(),
        email: normalizedEmail,
        phone: phone ? String(phone).trim() : null,
        password: null,
        role: 'user',
        isGuest: true,
      },
    });
  } catch (e) {
    // 2 tab cung checkout guest voi cung email cung luc -> 1 cai thua unique constraint.
    // Doc lai ban vua duoc tao boi request kia, khong can bao loi cho khach.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const raced = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (raced) return raced;
    }
    throw e;
  }
}

// POST /api/orders/guest — [GUEST CHECKOUT] dat hang khong can dang nhap/dang ky.
// Gio hang gui thang trong body (khach khong co Cart trong DB, gio hang nam o localStorage phia FE).
exports.createGuestOrder = asyncHandler(async (req, res) => {
  const { contact, shippingAddress, note, captchaToken } = req.body;
  const paymentMethod = req.body.paymentMethod || 'cod';
  const couponCode = req.body.couponCode ? String(req.body.couponCode).trim().toUpperCase() : null;

  // [SECURITY: BOT DEFENSE] Xac minh CAPTCHA neu co cau hinh
  await verifyCaptcha(captchaToken, req.ip);

  const guestItems = normalizeGuestItems(req.body.items);
  if (guestItems.length === 0) {
    throw ApiError.badRequest('Gio hang dang trong hoac khong hop le', 'EMPTY_CART');
  }

  // [SECURITY: INVENTORY DOS DEFENSE] Gioi han tong so luong tren 1 don COD khach vang lai
  const totalQuantity = guestItems.reduce((sum, item) => sum + item.quantity, 0);
  if (totalQuantity > 10) {
    throw ApiError.badRequest(
      'Khach vang lai chi duoc dat toi da 10 doi giay tren mot don hang COD',
      'EXCEEDED_MAX_GUEST_QUANTITY'
    );
  }

  const guestUser = await findOrCreateGuestUser(contact);
  const userId = guestUser.id;

  // [SECURITY: INVENTORY DOS DEFENSE] Chan spam flood tao nhieu don Pending lam can kiet kho hang
  const pendingCount = await prisma.order.count({
    where: {
      userId: guestUser.id,
      status: 'pending',
    },
  });
  if (pendingCount >= 3) {
    throw ApiError.badRequest(
      'Ban dang co 3 don hang dang cho xu ly. Vui long cho shop xac nhan cac don cu truoc khi dat tiep.',
      'TOO_MANY_PENDING_ORDERS'
    );
  }

  let order = null;
  for (let attempt = 1; ; attempt++) {
    try {
      order = await createOrderTransaction({
        userId,
        orderNumber: generateOrderNumber(),
        shippingAddress,
        paymentMethod,
        couponCode,
        note,
        guestItems,
      });
      break;
    } catch (err) {
      if (isRetryable(err, attempt)) {
        await sleep(backoffDelay(attempt));
        continue;
      }
      if (isConflictError(err)) throw await explainStockConflict(guestItems, err);
      throw err;
    }
  }

  // Tra them email de FE nhac khach nho email nay de tra cuu don sau nay (GET /api/orders/lookup)
  res.status(201).json({ order: orderFull(order), guestEmail: guestUser.email });
});

// GET /api/orders/lookup?orderNumber=...&email=... — [GUEST CHECKOUT] tra cuu 1 don, khong can dang nhap.
// Dung chung duoc ca cho don cua khach lan don cua nguoi co tai khoan that (chi can biet dung
// ma don + email). Day la trade-off pho bien cua cac san TMDT lon (Amazon, FedEx...) khi "track
// don khong can dang nhap" — email dong vai tro nhu 1 "chia khoa" nhe, KHONG thay the dang nhap that.
exports.lookupOrder = asyncHandler(async (req, res) => {
  const orderNumber = String(req.query.orderNumber || '').trim();
  const email = String(req.query.email || '').toLowerCase().trim();

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { ...ORDER_INCLUDE, user: { select: { email: true } } },
  });

  // Khong phan biet "khong ton tai ma don" voi "email sai" -> tranh lo cho do doan ma don that
  if (!order || order.user.email !== email) {
    throw ApiError.notFound('Khong tim thay don hang voi ma va email nay', 'ORDER_NOT_FOUND');
  }

  // Nguoi tra cuu da tu nhap dung email roi -> khong can tra lai user.id/name (thong tin noi bo,
  // khong phuc vu viec xem don). Bo field user truoc khi serialize de orderFull() bo qua khoi user.
  res.json({ order: orderFull({ ...order, user: undefined }) });
});

// POST /api/orders/lookup/send-link — [MAGIC LINK] Gui link tra cuu toan bo don hang vao email khach
exports.sendMagicLookupLink = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const clientUrl = req.headers.origin || process.env.CLIENT_URL || 'http://localhost:3000';

  const result = await generateAndSaveMagicLink(email, clientUrl);

  res.json({
    status: 'ok',
    message: `Lien ket tra cuu don hang da duoc gui toi email ${email}. Vui long kiem tra hop thu.`,
    details: {
      expiresInMinutes: 15,
      debugToken: result.debugToken,
    },
  });
});

// POST /api/orders/lookup/verify — [MAGIC LINK] Xac thuc token va tra ve tat ca don hang cua email
exports.verifyMagicLookupLink = asyncHandler(async (req, res) => {
  const { token } = req.body;
  const verification = await verifyMagicLink(token);

  if (!verification.valid) {
    throw ApiError.badRequest(verification.message, verification.code);
  }

  const email = verification.email;

  // Tim tat ca don hang thuoc ve email nay (ca user that va guest cu)
  const orders = await prisma.order.findMany({
    where: {
      user: { email },
    },
    include: ORDER_INCLUDE,
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    email,
    orders: orders.map((o) => orderFull({ ...o, user: undefined })),
  });
});

// POST /api/orders
exports.createOrder = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { shippingAddress, note, captchaToken } = req.body;
  const paymentMethod = req.body.paymentMethod || 'cod';
  const couponCode = req.body.couponCode ? String(req.body.couponCode).trim().toUpperCase() : null;

  // [SECURITY: BOT DEFENSE] Xac minh CAPTCHA neu co cau hinh
  await verifyCaptcha(captchaToken, req.ip);

  // Pre-check ngoai transaction: bao loi som, khoi mo transaction Serializable vo ich
  const cart = await prisma.cart.findUnique({
    where: { userId },
    select: { id: true, _count: { select: { items: true } } },
  });
  if (!cart || cart._count.items === 0) {
    throw ApiError.badRequest('Gio hang dang trong', 'EMPTY_CART');
  }

  // [v3.1 FIX F] Retry khi trung orderNumber hoac transaction conflict (P2034)
  let order = null;
  for (let attempt = 1; ; attempt++) {
    try {
      order = await createOrderTransaction({
        userId,
        orderNumber: generateOrderNumber(),
        shippingAddress,
        paymentMethod,
        couponCode,
        note,
      });
      break;
    } catch (err) {
      if (isRetryable(err, attempt)) {
        await sleep(backoffDelay(attempt));
        continue;
      }
      // Het luot retry vi tranh chap -> doc lai kho de bao dung ly do cho khach.
      // Nguoi thua cuoc khi gianh doi cuoi cung phai thay "het hang",
      // chu khong phai "he thong dang ban".
      if (isConflictError(err)) throw await explainConflict(userId, err);
      throw err;
    }
  }

  res.status(201).json({ order: orderFull(order) });
});

// GET /api/orders — don cua chinh minh, moi nhat truoc
exports.listOrders = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

  const where = { userId: req.user.id };
  if (req.query.status) where.status = String(req.query.status);

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: ORDER_INCLUDE,
    }),
  ]);

  res.json({
    orders: orders.map((o) => ({
      ...orderSummary(o),
      items: orderFull(o).items, // FE hien thumbnail san pham ngay trong danh sach
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  });
});

// GET /api/orders/:id — chi xem duoc don cua chinh minh
exports.getOrder = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const order = await prisma.order.findUnique({ where: { id }, include: ORDER_INCLUDE });

  if (!order || order.userId !== req.user.id) {
    throw ApiError.notFound('Khong tim thay don hang', 'ORDER_NOT_FOUND');
  }

  res.json({ order: orderFull(order) });
});

// Hoan ton kho cho tat ca dong cua 1 don. Dung chung boi user-cancel va admin-cancel.
// Phai goi BEN TRONG mot transaction (nhan tx).
async function restoreStock(tx, orderId) {
  const items = await tx.orderItem.findMany({
    where: { orderId },
    select: { productId: true, size: true, quantity: true },
  });

  for (const item of items) {
    // productId = null nghia la SP da bi xoa cung (onDelete: SetNull) -> khong con kho de hoan
    if (item.productId === null) continue;

    await tx.productVariant.updateMany({
      where: { productId: item.productId, size: item.size },
      data: { stock: { increment: item.quantity } },
    });
  }
}

// PUT /api/orders/:id/cancel
exports.cancelOrder = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const order = await prisma.$transaction(
    async (tx) => {
      const current = await tx.order.findUnique({ where: { id } });

      if (!current || current.userId !== req.user.id) {
        throw ApiError.notFound('Khong tim thay don hang', 'ORDER_NOT_FOUND');
      }
      // Chi huy duoc khi shop chua xac nhan
      if (current.status !== 'pending') {
        throw ApiError.badRequest(
          'Don hang dang o trang thai "' + current.status + '", khong the huy',
          'ORDER_NOT_CANCELLABLE'
        );
      }

      await restoreStock(tx, id);

      // Luu y: luot coupon KHONG duoc hoan lai khi huy don (theo dac ta muc 5.5).
      // Neu sau nay muon hoan, decrement coupon.usedCount + couponUsage.usedCount ngay tai day.
      return tx.order.update({
        where: { id },
        data: { status: 'cancelled' },
        include: ORDER_INCLUDE,
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 15000 }
  );

  res.json({ order: orderFull(order) });
});

exports.restoreStock = restoreStock;
exports.generateOrderNumber = generateOrderNumber;
exports.ORDER_INCLUDE = ORDER_INCLUDE;
