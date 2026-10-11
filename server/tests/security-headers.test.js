// tests/security-headers.test.js — TDD Verification for Helmet Security Headers
process.env.PORT = '5093';
process.env.TEST_BASE = 'http://127.0.0.1:5093';

const { check, section, summary } = require('./helpers');

async function run() {
  section('1. Kiem tra Security Headers tren response API');
  const res = await fetch(process.env.TEST_BASE + '/api/health');
  check('Endpoint /api/health phai tra ve 200 OK', res.status === 200);

  const headers = {};
  for (const [k, v] of res.headers.entries()) {
    headers[k.toLowerCase()] = v;
  }

  // 1. Chong Clickjacking
  check(
    'X-Frame-Options duoc thiet lap (SAMEORIGIN hoac DENY)',
    headers['x-frame-options'] === 'SAMEORIGIN' || headers['x-frame-options'] === 'DENY',
    headers['x-frame-options']
  );

  // 2. Directive frame-ancestors trong Content-Security-Policy
  check(
    'Content-Security-Policy co directive frame-ancestors',
    !!headers['content-security-policy'] && headers['content-security-policy'].includes('frame-ancestors'),
    headers['content-security-policy']
  );

  // 3. Chong MIME confusion attack
  check(
    'X-Content-Type-Options: nosniff duoc thiet lap',
    headers['x-content-type-options'] === 'nosniff',
    headers['x-content-type-options']
  );

  // 4. Strict-Transport-Security (HSTS)
  check(
    'Strict-Transport-Security (HSTS) duoc thiet lap',
    !!headers['strict-transport-security'],
    headers['strict-transport-security']
  );

  // 5. Xoa header lo thong tin cong nghe (X-Powered-By)
  check(
    'Header x-powered-by bi go bo hoan toan',
    headers['x-powered-by'] === undefined,
    headers['x-powered-by']
  );

  // 6. Cross-Origin-Resource-Policy cho phep REST API phan phoi toi Frontend
  check(
    'Cross-Origin-Resource-Policy duoc thiet lap cross-origin',
    headers['cross-origin-resource-policy'] === 'cross-origin',
    headers['cross-origin-resource-policy']
  );

  // 7. Cac header bao mat tieu chuan khac cua Helmet
  check(
    'X-DNS-Prefetch-Control duoc thiet lap',
    headers['x-dns-prefetch-control'] === 'off',
    headers['x-dns-prefetch-control']
  );

  check(
    'X-Download-Options duoc thiet lap (noopen)',
    headers['x-download-options'] === 'noopen',
    headers['x-download-options']
  );
}

const app = require('../server');

setTimeout(() => {
  run()
    .then(() => {
      const ok = summary();
      process.exit(ok ? 0 : 1);
    })
    .catch((err) => {
      console.error('Test error:', err);
      process.exit(2);
    });
}, 500);
