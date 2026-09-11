// server/controllers/cartController.js
// [FIX 3.1] Cart trong DB chi danh cho user da dang nhap.
// Guest giu gio o localStorage (Pinia) roi goi POST /api/cart/merge sau khi dang nhap.
const prisma = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { D, round2, toNum, shippingFeeFor } = require('../utils/money');

const CART_ITEM_INCLUDE = {
  product: {
    select: {
      id: true,
      title: true,
      handle: true,
      price: true,
      compareAtPrice: true,
      isActive: true,
      images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } },
      variants: { select: { size: true, stock: true } },
    },
  },
};

async function getOrCreateCart(userId, client = prisma) {
  const existing = await client.cart.findUnique({ where: { userId } });
  if (existing) return existing;
  return client.cart.create({ data: { userId } });
}

// Gom logic dung chung: doc gio + tinh tien + danh dau item het hang
async function buildCartResponse(userId, client = prisma) {
  const cart = await client.cart.findUnique({
    where: { userId },
    include: { items: { include: CART_ITEM_INCLUDE, orderBy: { id: 'asc' } } },
  });

  const rawItems = cart ? cart.items : [];

  const items = rawItems.map((item) => {
    const variant = item.product.variants.find((v) => v.size === item.size);
    const stock = variant ? variant.stock : 0;
    return {
      id: item.id,
      cartItemId: item.id,
      productId: item.productId,
      size: item.size,
      quantity: item.quantity,
      stock,
      // FE dung 2 co nay de canh bao truoc khi checkout
      available: item.product.isActive && stock >= item.quantity,
      lineTotal: toNum(round2(D(item.product.price).mul(item.quantity))),
      product: {
        id: item.product.id,
        title: item.product.title,
        handle: item.product.handle,
        price: toNum(item.product.price),
        compareAtPrice: toNum(item.product.compareAtPrice),
        isActive: item.product.isActive,
        images: item.product.images,
      },
    };
  });

  const subtotal = items.reduce((sum, i) => sum.add(D(i.lineTotal)), D(0));

  return {
    cartId: cart ? cart.id : null,
    items,
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotal: toNum(round2(subtotal)),
    shippingFee: toNum(shippingFeeFor(subtotal)),
    hasUnavailableItems: items.some((i) => !i.available),
  };
}

// Kiem tra SP con ban + con du hang cho so luong mong muon
async function assertPurchasable(productId, size, desiredQty, client = prisma) {
  const product = await client.product.findUnique({
    where: { id: productId },
    select: { id: true, title: true, isActive: true },
  });
  if (!product) throw ApiError.notFound('San pham khong ton tai', 'PRODUCT_NOT_FOUND');
  if (!product.isActive) throw ApiError.badRequest(product.title + ' da ngung ban', 'PRODUCT_INACTIVE');

  const variant = await client.productVariant.findUnique({
    where: { productId_size: { productId, size } },
    select: { stock: true },
  });
  if (!variant) throw ApiError.badRequest(product.title + ' khong co size ' + size, 'NO_VARIANT');

  if (variant.stock < desiredQty) {
    throw ApiError.badRequest(
      product.title + ' size ' + size + ' chi con ' + variant.stock + ' doi',
      'OUT_OF_STOCK'
    );
  }
  return { product, variant };
}

// Chan user A sua cartItem cua user B
async function findOwnedCartItem(cartItemId, userId) {
  const item = await prisma.cartItem.findUnique({
    where: { id: cartItemId },
    include: { cart: { select: { userId: true } } },
  });
  if (!item || item.cart.userId !== userId) {
    throw ApiError.notFound('Khong tim thay san pham trong gio hang', 'CART_ITEM_NOT_FOUND');
  }
  return item;
}

// GET /api/cart
exports.getCart = asyncHandler(async (req, res) => {
  res.json(await buildCartResponse(req.user.id));
});

// POST /api/cart/add
exports.addItem = asyncHandler(async (req, res) => {
  const productId = Number(req.body.productId);
  const size = String(req.body.size);
  const quantity = Number(req.body.quantity === undefined ? 1 : req.body.quantity);

  const cart = await getOrCreateCart(req.user.id);

  const existing = await prisma.cartItem.findUnique({
    where: { cartId_productId_size: { cartId: cart.id, productId, size } },
  });

  // Tong so luong SAU khi them phai <= ton kho (khong chi rieng phan them moi)
  const desiredQty = (existing ? existing.quantity : 0) + quantity;
  await assertPurchasable(productId, size, desiredQty);

  if (existing) {
    await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: desiredQty } });
  } else {
    await prisma.cartItem.create({ data: { cartId: cart.id, productId, size, quantity } });
  }

  res.status(201).json(await buildCartResponse(req.user.id));
});

// PUT /api/cart/update
exports.updateItem = asyncHandler(async (req, res) => {
  const cartItemId = Number(req.body.cartItemId);
  const quantity = Number(req.body.quantity);

  const item = await findOwnedCartItem(cartItemId, req.user.id);

  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: item.id } });
  } else {
    // Chi kiem tra ton kho khi TANG: dong dang vuot ton kho (kho bi giam sau khi them)
    // van phai giam duoc tung buoc, khong bi chan cho toi khi giam dung bang ton kho
    if (quantity > item.quantity) await assertPurchasable(item.productId, item.size, quantity);
    await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });
  }

  res.json(await buildCartResponse(req.user.id));
});

// DELETE /api/cart/remove/:cartItemId
exports.removeItem = asyncHandler(async (req, res) => {
  const item = await findOwnedCartItem(Number(req.params.cartItemId), req.user.id);
  await prisma.cartItem.delete({ where: { id: item.id } });
  res.json(await buildCartResponse(req.user.id));
});

// DELETE /api/cart/clear
exports.clearCart = asyncHandler(async (req, res) => {
  const cart = await prisma.cart.findUnique({ where: { userId: req.user.id } });
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  res.json(await buildCartResponse(req.user.id));
});

// POST /api/cart/merge  — [FIX 3.1] guest cart (localStorage) -> DB sau khi dang nhap
exports.mergeCart = asyncHandler(async (req, res) => {
  const incoming = Array.isArray(req.body.items) ? req.body.items : [];
  const cart = await getOrCreateCart(req.user.id);

  // Gop truoc cac dong trung productId+size (phong khi FE gui trung)
  const merged = new Map();
  for (const raw of incoming) {
    const productId = Number(raw.productId);
    const size = String(raw.size === undefined ? '' : raw.size);
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(productId) || !size) continue;
    if (!Number.isInteger(quantity) || quantity <= 0) continue;
    const key = productId + '::' + size;
    merged.set(key, (merged.get(key) || 0) + quantity);
  }

  // Merge kieu "best effort": mon nao het hang thi cat bot va bao lai cho FE,
  // KHONG lam hong ca lan dang nhap chi vi 1 mon het hang.
  const skipped = [];

  for (const [key, quantity] of merged) {
    const sep = key.indexOf('::');
    const productId = Number(key.slice(0, sep));
    const size = key.slice(sep + 2);

    const existing = await prisma.cartItem.findUnique({
      where: { cartId_productId_size: { cartId: cart.id, productId, size } },
    });

    const desiredQty = (existing ? existing.quantity : 0) + quantity;
    let finalQty = desiredQty;

    try {
      await assertPurchasable(productId, size, desiredQty);
    } catch (err) {
      // Con it hang -> lay toi da co the; het sach -> bo qua mon do
      const variant = await prisma.productVariant.findUnique({
        where: { productId_size: { productId, size } },
        select: { stock: true, product: { select: { title: true, isActive: true } } },
      });
      const maxQty = variant && variant.product.isActive ? variant.stock : 0;

      skipped.push({
        productId,
        size,
        requested: desiredQty,
        merged: maxQty,
        reason: err.code || 'UNAVAILABLE',
        message: err.message,
      });

      if (maxQty <= 0) {
        if (existing) await prisma.cartItem.delete({ where: { id: existing.id } });
        continue;
      }
      finalQty = maxQty;
    }

    if (existing) {
      await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity: finalQty } });
    } else {
      await prisma.cartItem.create({ data: { cartId: cart.id, productId, size, quantity: finalQty } });
    }
  }

  const cartResponse = await buildCartResponse(req.user.id);
  res.json({ ...cartResponse, skipped });
});

exports.buildCartResponse = buildCartResponse;
exports.getOrCreateCart = getOrCreateCart;
exports.assertPurchasable = assertPurchasable;
