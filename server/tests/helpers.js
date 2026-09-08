// Helper: fetch co giu cookie (mo phong trinh duyet)
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:5077';

class Client {
  constructor(name) {
    this.name = name;
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => k + '=' + v).join('; ');
  }

  absorb(res) {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const line of raw) {
      const [pair] = line.split(';');
      const idx = pair.indexOf('=');
      const key = pair.slice(0, idx).trim();
      const val = pair.slice(idx + 1).trim();
      if (val === '' ) this.cookies.delete(key);
      else this.cookies.set(key, val);
    }
  }

  async req(method, url, body) {
    const headers = { 'Content-Type': 'application/json' };
    const ck = this.cookieHeader();
    if (ck) headers.Cookie = ck;
    const csrf = this.cookies.get('csrf_token');
    if (csrf) headers['X-CSRF-Token'] = csrf;

    const res = await fetch(BASE + url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    this.absorb(res);
    let data = null;
    const text = await res.text();
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  }

  get(u) { return this.req('GET', u); }
  post(u, b) { return this.req('POST', u, b); }
  put(u, b) { return this.req('PUT', u, b); }
  del(u, b) { return this.req('DELETE', u, b); }
}

let pass = 0, fail = 0;
const failures = [];

function check(label, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else {
    fail++; failures.push(label);
    console.log('  FAIL  ' + label + (detail !== undefined ? '  >> ' + JSON.stringify(detail).slice(0, 300) : ''));
  }
}

function section(title) { console.log('\n=== ' + title + ' ==='); }

function summary() {
  console.log('\n' + '='.repeat(52));
  console.log('KET QUA: ' + pass + ' pass, ' + fail + ' fail');
  if (fail) { console.log('That bai:'); failures.forEach((f) => console.log('  - ' + f)); }
  return fail === 0;
}

module.exports = { Client, check, section, summary, BASE };
