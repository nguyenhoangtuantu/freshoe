const Excel = require('exceljs');
const db = require('../../config/db');
const { slugify } = require('../../utils/slug');
const ApiError = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');

const headers = ['Product', 'Original price', 'Discount (%)', 'Gender', 'Category', 'Sizes', 'Stock per size', 'Image URLs', 'Description'];
const invalid = message => ApiError.badRequest(message, 'INVALID_IMPORT');
const key = value => value.trim().toLowerCase();

exports.template = asyncHandler(async (req, res) => {
  const book = new Excel.Workbook();
  const sheet = book.addWorksheet('Products', { views: [{ state: 'frozen', ySplit: 1 }] });
  const example = book.addWorksheet('Example');
  for (const tab of [sheet, example]) {
    tab.columns = headers.map((header, i) => ({ header, width: [38, 20, 18, 15, 24, 24, 20, 55, 55][i] }));
    const row = tab.getRow(1);
    row.height = 26;
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF203C33' } };
    tab.getColumn(2).numFmt = '"$"#,##0.00';
    tab.getColumn(6).numFmt = '@';
  }
  example.addRow(['Ember Sprint', 105, 20, 'mens', 'Runners', '7,8,9,10', 10,
    'https://images.unsplash.com/photo-1542291026-7eec264c27ff', 'Lightweight everyday shoes']);
  example.addRow([]);
  for (const line of [
    'Fill the Products sheet only. One new product per row, up to 100 rows. Existing products cannot be overwritten.',
    'Required: product name, original price in USD, sizes separated by commas and stock per size.',
    'Discount: enter 20 for 20% off. Gender: mens, womens, unisex, kids or toddler. Blank defaults to unisex.',
    'Category: use a name from Categories or leave blank. Separate image links with | and put the cover first.',
  ]) {
    const row = example.addRow([line]);
    example.mergeCells(row.number, 1, row.number, 8);
  }
  const categories = book.addWorksheet('Categories');
  categories.getColumn(1).width = 40;
  categories.addRow(['Available categories']).font = { bold: true };
  for (const c of await db.category.findMany({ select: { name: true }, orderBy: { name: 'asc' } })) categories.addRow([c.name]);
  res.attachment('FreshShoe-import.xlsx').send(await book.xlsx.writeBuffer());
});

function parseRow(row, categories) {
  const values = headers.map((_, i) => {
    const cell = row.getCell(i + 1);
    const value = cell.value;
    if (value == null) return '';
    if (i === 7 && cell.hyperlink) return cell.hyperlink.trim();
    if (!['number', 'string'].includes(typeof value)) throw invalid('Use plain values in ' + headers[i]);
    if (i === 2 && typeof value === 'number' && cell.numFmt?.includes('%')) return String(Math.round(value * 10000) / 100);
    return String(value).trim();
  });
  const [title, original, discount, gender, category, sizes, stock, images, description] = values;
  const handle = slugify(title);
  if (!handle || title.length > 200) throw invalid('Enter a product title up to 200 characters.');
  const decimal = /^\d+(\.\d{1,2})?$/;
  if (!decimal.test(original) || Number(original) >= 100000000) throw invalid('Invalid original price.');
  if (discount && (!decimal.test(discount) || Number(discount) > 100)) throw invalid('Discount must be 0–100.');
  if (gender && !['mens','womens','unisex','kids','toddler'].includes(key(gender))) throw invalid('Unknown gender.');
  if (category && !categories.has(key(category))) throw invalid('Unknown category: ' + category);
  if (!/^\d+$/.test(stock) || Number(stock) > 100000) throw invalid('Stock must be an integer from 0 to 100000.');
  const list = sizes.split(',').map(s => s.trim());
  if (list.length > 50 || list.some(s => !s || s.length > 20) || new Set(list.map(key)).size !== list.length) {
    throw invalid('Provide 1–50 unique sizes separated by commas.');
  }
  const urls = images ? images.split('|').map(s => s.trim()) : [];
  if (urls.length > 20 || urls.some(url => !/^https?:\/\/[^\s|]+$/i.test(url) || !URL.canParse(url))) {
    throw invalid('Provide up to 20 HTTP or HTTPS image URLs separated by |.');
  }
  const price = Math.round(Math.round(Number(original) * 100) * (10000 - Math.round(Number(discount) * 100)) / 10000) / 100;
  return { title, handle, price, compareAtPrice: price < Number(original) ? Number(original) : null,
    categoryId: categories.get(key(category)) ?? null, gender: key(gender) || 'unisex', description: description || null,
    variants: list.map(size => ({ size, stock: Number(stock) })), urls };
}

async function inspect(buffer, client) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw invalid('Select an Excel workbook.');
  const book = new Excel.Workbook();
  try { await book.xlsx.load(buffer); } catch { throw invalid('Cannot read this workbook. Use the .xlsx template.'); }
  const sheet = book.getWorksheet('Products');
  if (!sheet || headers.some((h, i) => sheet.getRow(1).getCell(i + 1).text.trim() !== h)) {
    throw invalid('Use the Products sheet and keep the template headers.');
  }
  if (sheet.actualRowCount > 101) throw invalid('Import up to 100 products per file.');
  const categories = new Map((await client.category.findMany({ select: { id: true, name: true } })).map(c => [key(c.name), c.id]));
  const seen = new Set();
  const rows = [];
  sheet.eachRow((row, line) => {
    if (line === 1) return;
    try {
      const product = parseRow(row, categories);
      if (seen.has(product.handle)) throw invalid('Duplicate product in this file.');
      seen.add(product.handle);
      rows.push({ line, product });
    } catch (err) {
      if (err.code !== 'INVALID_IMPORT') throw err;
      rows.push({ line, error: err.message });
    }
  });
  if (!rows.length) throw invalid('Fill in the Products sheet before importing.');
  const existing = await client.product.findMany({
    where: { OR: [{ handle: { in: [...seen] } }, ...rows.filter(r => r.product).map(r =>
      ({ title: { equals: r.product.title, mode: 'insensitive' } }))] },
    select: { handle: true, title: true },
  });
  for (const row of rows) {
    if (row.product && existing.some(p => p.handle === row.product.handle || key(p.title) === key(row.product.title))) {
      row.error = 'Product already exists.';
    }
  }
  return rows;
}

async function insert(client, rows) {
  return client.$transaction(async tx => {
    const created = await tx.product.createManyAndReturn({
      data: rows.map(({ product: { variants, urls, ...product } }) => product),
      select: { id: true, handle: true },
    });
    const ids = new Map(created.map(p => [p.handle, p.id]));
    await tx.productVariant.createMany({ data: rows.flatMap(({ product: p }) =>
      p.variants.map(v => ({ ...v, productId: ids.get(p.handle) }))) });
    const images = rows.flatMap(({ product: p }) =>
      p.urls.map((url, i) => ({ productId: ids.get(p.handle), url, position: i + 1 })));
    if (images.length) await tx.productImage.createMany({ data: images });
  });
}

exports.importProducts = asyncHandler(async (req, res) => {
  const rows = await inspect(req.body, db);
  if (req.params.action === 'confirm' && rows.every(row => !row.error)) {
    await insert(db, rows);
    return res.status(201).json({ created: rows.length });
  }
  res.json({ rows: rows.map(({ line, product, error }) => ({
    line, error, title: product?.title, price: product?.price,
    stock: product?.variants.reduce((sum, v) => sum + v.stock, 0),
  })) });
});
