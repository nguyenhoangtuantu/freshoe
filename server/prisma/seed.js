// server/prisma/seed.js
// Chay: npm run seed   (hoac: node prisma/seed.js)
//
// [FIX 3.6] Mat khau admin doc tu .env, KHONG hardcode.
// [FIX 3.8] Doi vendor "Allbirds" -> BRAND_NAME. Du lieu chi dung cho hoc tap/demo.
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const { slugify } = require('../utils/slug');

const DATA_FILE = path.resolve(__dirname, '../../allbirds_shoes_data.json');
const BRAND = process.env.BRAND_NAME || 'Terravia';

// Sinh so "ngau nhien" nhung ON DINH: seed lai nhieu lan van ra cung ton kho,
// de test nhat quan (khong bi moi lan seed moi khac).
function stableHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const stableInt = (key, min, max) => min + (stableHash(key) % (max - min + 1));

// Doi ten thuong hieu trong moi chuoi text
const rebrand = (text) => (text ? String(text).replace(/allbirds/gi, BRAND) : text);

// Xoa the HTML neu co (schema quy dinh description luu TEXT THUAN)
const stripHtml = (text) =>
  text ? String(text).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : null;

// Ten category dep tu silhouette: "runner up" -> "Runner Ups"
function categoryName(silhouette) {
  const titled = silhouette
    .split(/[\s-]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return titled + 's';
}

function loadProducts() {
  if (!fs.existsSync(DATA_FILE)) {
    console.error('Khong tim thay file du lieu: ' + DATA_FILE);
    process.exit(1);
  }
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const products = raw.products || [];
  if (products.length === 0) {
    console.error('File du lieu khong co san pham nao');
    process.exit(1);
  }
  return products;
}

// ==================== ADMIN ====================
async function seedAdmin() {
  const email = (process.env.ADMIN_SEED_EMAIL || 'admin@store.com').toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD;

  if (!password) {
    console.error('Chua dat ADMIN_SEED_PASSWORD trong .env — dung seed.');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('ADMIN_SEED_PASSWORD phai dai it nhat 8 ky tu.');
    process.exit(1);
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { email },
    update: {}, // seed lai KHONG ghi de mat khau da doi
    create: { name: 'Admin', email, password: hashedPassword, role: 'admin' },
  });

  console.log('  Admin: ' + email);
  console.log('  >> QUAN TRONG: doi mat khau admin ngay sau khi seed!');
}

// ==================== CATEGORIES ====================
async function seedCategories(products) {
  // Dem so SP theo silhouette de sap xep category theo do pho bien
  const counts = new Map();
  for (const p of products) {
    const s = (p.silhouette || '').trim();
    if (!s) continue;
    counts.set(s, (counts.get(s) || 0) + 1);
  }

  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const slugBySilhouette = new Map();

  for (let i = 0; i < sorted.length; i++) {
    const [silhouette, count] = sorted[i];
    const slug = slugify(silhouette);
    const name = categoryName(silhouette);

    // Anh dai dien category = anh dau tien cua SP dau tien thuoc silhouette do
    const sample = products.find((p) => p.silhouette === silhouette && p.images.length > 0);
    const imageUrl = sample ? sample.images[0].original : null;

    const category = await prisma.category.upsert({
      where: { slug },
      update: { name, sortOrder: i, imageUrl },
      create: {
        name,
        slug,
        description: 'Bo suu tap ' + name + ' cua ' + BRAND,
        imageUrl,
        sortOrder: i,
      },
    });

    slugBySilhouette.set(silhouette, category.id);
    console.log('  ' + name + ' (' + slug + ') — ' + count + ' SP');
  }

  return slugBySilhouette;
}

// ==================== PRODUCTS ====================
async function seedOneProduct(raw, index, categoryIdBySilhouette) {
  const handle = slugify(rebrand(raw.handle || raw.title));
  const price = Number(raw.price);

  // File goc co compare_at_price = "0.00" (vo nghia) -> tu tao sale cho ~1/7 SP
  // de con test duoc badge giam gia tren giao dien.
  const onSale = index % 7 === 3;
  const compareAtPrice = onSale ? Math.round(price * 1.25 * 100) / 100 : null;

  const silhouette = (raw.silhouette || '').trim() || null;
  const categoryId = silhouette ? categoryIdBySilhouette.get(silhouette) || null : null;

  const data = {
    title: rebrand(raw.title),
    handle,
    description: stripHtml(rebrand(raw.description)),
    price,
    compareAtPrice,
    categoryId,
    gender: (raw.gender || '').trim() || 'unisex', // cot NOT NULL
    material: (raw.material || '').trim() || null,
    hue: (raw.hue || '').trim() || null,
    // File goc khong co truong color rieng — lay phan trong ngoac cua title,
    // vd "... - Natural Black (Dark Grey Sole)" -> "Natural Black"
    color: (() => {
      const m = String(raw.title).match(/-\s*([^-(]+?)\s*(?:\(|$)/);
      return m ? m[1].trim() : null;
    })(),
    silhouette,
    featured: index % 18 === 0, // ~12 SP noi bat cho trang chu
    isActive: true,
  };

  const product = await prisma.product.upsert({
    where: { handle },
    update: data,
    create: data,
  });

  // Ghi de variants + images: xoa cu roi tao lai -> seed lai nhieu lan khong bi nhan doi
  await prisma.productVariant.deleteMany({ where: { productId: product.id } });
  await prisma.productImage.deleteMany({ where: { productId: product.id } });

  const sizes = Array.isArray(raw.sizes) ? raw.sizes : [];
  if (sizes.length > 0) {
    await prisma.productVariant.createMany({
      data: sizes.map((s) => ({
        productId: product.id,
        size: String(s.size),
        // Ton kho on dinh 0-30. Vai size se = 0 de test nut size bi disable.
        stock: stableInt(handle + ':' + s.size, 0, 30),
        sku: s.sku ? String(s.sku) : null,
      })),
      skipDuplicates: true,
    });
  }

  const images = Array.isArray(raw.images) ? raw.images : [];
  if (images.length > 0) {
    await prisma.productImage.createMany({
      data: images.map((img, i) => ({
        productId: product.id,
        url: img.original,
        position: img.position || i + 1,
      })),
    });
  }

  return product;
}

async function seedProducts(products, categoryIdBySilhouette) {
  const CHUNK = 8; // chay song song 8 SP mot -> nhanh hon ma khong lam nghen connection pool
  let done = 0;

  for (let i = 0; i < products.length; i += CHUNK) {
    const chunk = products.slice(i, i + CHUNK);
    await Promise.all(chunk.map((raw, j) => seedOneProduct(raw, i + j, categoryIdBySilhouette)));
    done += chunk.length;
    process.stdout.write('\r  Da seed ' + done + '/' + products.length + ' san pham...');
  }
  process.stdout.write('\n');
}

// ==================== COUPONS ====================
async function seedCoupons() {
  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  const endDate = new Date(now.getFullYear() + 1, now.getMonth(), 1);

  const coupons = [
    {
      code: 'SALE20',
      type: 'percent',
      value: 20,
      minOrderAmount: 100,
      maxDiscount: 50, // giam 20% nhung toi da $50
      usageLimit: 500,
      usagePerUser: 1,
    },
    {
      code: 'WELCOME15',
      type: 'fixed',
      value: 15,
      minOrderAmount: 75,
      maxDiscount: null,
      usageLimit: 1000,
      usagePerUser: 1,
    },
    {
      code: 'FREESHIP',
      type: 'fixed',
      value: 5,
      minOrderAmount: 0,
      maxDiscount: null,
      usageLimit: 1000,
      usagePerUser: 3,
    },
    {
      // Ma da het han — de test truong hop bao loi
      code: 'EXPIRED10',
      type: 'percent',
      value: 10,
      minOrderAmount: 0,
      maxDiscount: null,
      usageLimit: 100,
      usagePerUser: 1,
      startDate: new Date(now.getFullYear() - 1, 0, 1),
      endDate: new Date(now.getFullYear() - 1, 11, 31),
    },
  ];

  for (const c of coupons) {
    const payload = { startDate, endDate, isActive: true, ...c };
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: payload,
      create: payload,
    });
    console.log('  ' + c.code + ' (' + c.type + ' ' + c.value + ')');
  }
}

// ==================== MAIN ====================
async function main() {
  console.log('Bat dau seed — thuong hieu: ' + BRAND + '\n');

  const products = loadProducts();

  console.log('[1/4] Tai khoan admin');
  await seedAdmin();

  console.log('\n[2/4] Danh muc');
  const categoryIdBySilhouette = await seedCategories(products);

  console.log('\n[3/4] San pham (' + products.length + ')');
  await seedProducts(products, categoryIdBySilhouette);

  console.log('\n[4/4] Ma giam gia');
  await seedCoupons();

  const [productCount, variantCount, imageCount, categoryCount, couponCount] = await Promise.all([
    prisma.product.count(),
    prisma.productVariant.count(),
    prisma.productImage.count(),
    prisma.category.count(),
    prisma.coupon.count(),
  ]);

  console.log('\nSeed xong:');
  console.log('  Danh muc   : ' + categoryCount);
  console.log('  San pham   : ' + productCount);
  console.log('  Bien the   : ' + variantCount);
  console.log('  Hinh anh   : ' + imageCount);
  console.log('  Ma giam gia: ' + couponCount);
  console.log('\nLuu y ban quyen: du lieu/anh chi dung cho muc dich hoc tap, khong deploy public.');
}

main()
  .catch((e) => {
    console.error('\nSeed that bai:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
