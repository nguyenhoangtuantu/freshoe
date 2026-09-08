// server/utils/slug.js
// Bo dau tieng Viet + ky tu dac biet -> chuoi an toan cho URL
function slugify(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // bo dau
    .replace(/[Đ]/g, 'D')
    .replace(/[đ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// Them hau to -2, -3... cho den khi handle chua ton tai trong DB
async function uniqueSlug(base, exists) {
  const root = slugify(base) || 'item';
  let candidate = root;
  let n = 1;
  while (await exists(candidate)) {
    n += 1;
    candidate = root + '-' + n;
  }
  return candidate;
}

module.exports = { slugify, uniqueSlug };
