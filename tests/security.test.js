/**
 * tests/security.test.js: sign-in, roles, headers, CSRF and injection defences
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { app, request, signedIn } = require('./helpers');

test('API requires sign-in', async () => {
  for (const url of ['/api/associates', '/api/products?q=a', '/api/settings', '/api/reports/commissions']) {
    assert.equal((await request(app).get(url)).status, 401, url);
  }
  assert.equal((await request(app).post('/api/sales').send({})).status, 401);
});

test('wrong code, empty code and NoSQL-operator code are all refused', async () => {
  for (const code of ['nope', '', { $ne: null }, ['test-manager-code'], null]) {
    const res = await request(app).post('/api/auth/login').send({ code });
    assert.equal(res.status, 401, JSON.stringify(code));
  }
});

test('session cookie is httpOnly, SameSite=Strict and signed', async () => {
  const res = await request(app).post('/api/auth/login').send({ code: 'test-register-code' });
  const cookie = res.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /rc_session=s%3A/); // "s:" prefix = signed
});

test('tampered cookie (register → manager) is rejected', async () => {
  const res = await request(app).post('/api/auth/login').send({ code: 'test-register-code' });
  const cookie = res.headers['set-cookie'][0].split(';')[0];
  const forged = cookie.replace(encodeURIComponent('"register"'), encodeURIComponent('"manager"'));
  assert.notEqual(forged, cookie);
  assert.equal((await request(app).get('/api/reports/commissions').set('Cookie', forged)).status, 401);
});

test('register role cannot see reports or change staff/catalog; manager can', async () => {
  const reg = await signedIn('register');
  assert.equal((await reg.get('/api/reports/commissions')).status, 403);
  assert.equal((await reg.post('/api/associates').send({ name: 'X', employeeId: 'X1' })).status, 403);
  assert.equal((await reg.post('/api/products').send({ sku: 'X', name: 'X' })).status, 403);
  assert.equal((await reg.get('/api/sales')).status, 403);
  const mgr = await signedIn('manager');
  assert.equal((await mgr.get('/api/reports/commissions')).status, 200);
});

test('cross-site POST is blocked (CSRF)', async () => {
  const agent = await signedIn('register');
  const res = await agent.post('/api/sales').set('Origin', 'https://evil.example').send({});
  assert.equal(res.status, 403);
});

test('non-JSON POST is refused (blocks HTML-form CSRF)', async () => {
  const res = await request(app).post('/api/auth/login').type('form').send('code=test-register-code');
  assert.equal(res.status, 415);
});

test('oversized and malformed JSON bodies are refused safely', async () => {
  const big = await request(app).post('/api/auth/login').send({ code: 'x'.repeat(30000) });
  assert.equal(big.status, 413);
  const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"code":');
  assert.equal(bad.status, 400);
  assert.doesNotMatch(JSON.stringify(bad.body), /at |node_modules|stack/);
});

test('report dates are validated', async () => {
  const mgr = await signedIn('manager');
  assert.equal((await mgr.get('/api/reports/commissions?from=2026-13-99x')).status, 400);
  assert.equal((await mgr.get('/api/reports/commissions?from[$gt]=x')).status, 400);
});

test('security headers: strict CSP, no framework banner, no framing', async () => {
  const res = await request(app).get('/');
  assert.equal(res.status, 200);
  const csp = res.headers['content-security-policy'];
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
});

test('server code, secrets and package files are not downloadable', async () => {
  for (const url of ['/.env', '/server/config/index.js', '/package.json', '/../server/app.js', '/js/../../server/app.js', '/node_modules/express/package.json']) {
    const res = await request(app).get(url);
    assert.notEqual(res.status, 200, url);
  }
});

test('pages, styles, scripts, images and vendor files are served', async () => {
  for (const url of ['/', '/login', '/reports', '/css/theme.css', '/js/checkout.js', '/js/commission.js',
    '/images/products/coat.svg', '/vendor/bootstrap/css/bootstrap.min.css', '/vendor/bootstrap-icons/bootstrap-icons.min.css']) {
    assert.equal((await request(app).get(url)).status, 200, url);
  }
});

test('HTML pages contain no inline scripts or inline styles (CSP-ready)', () => {
  const dir = path.join(__dirname, '..', 'client', 'html');
  for (const f of fs.readdirSync(dir)) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8').replace(/<!--[\s\S]*?-->/g, ''); // ignore comments
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, `${f} has an inline <script>`);
    assert.doesNotMatch(html, /\sstyle=/i, `${f} has a style= attribute`);
    assert.doesNotMatch(html, /\son[a-z]+=/i, `${f} has an inline event handler`);
  }
});

test('client helpers: HTML escaping, safe redirects, safe image URLs', () => {
  const sandbox = { window: {}, URL, localStorage: undefined };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'utils.js'), 'utf8'), sandbox);
  const U = sandbox.window.Utils;
  assert.equal(U.esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(U.safeNext('/reports'), '/reports');
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)', null]) assert.equal(U.safeNext(bad), '/');
  assert.equal(U.safeImageUrl('/images/products/coat.svg'), '/images/products/coat.svg');
  assert.equal(U.safeImageUrl('https://cdn.example.com/a.jpg'), 'https://cdn.example.com/a.jpg');
  for (const bad of ['javascript:alert(1)', 'http://x.com/a.jpg', '/images/../.env', 'data:text/html;base64,AAAA']) assert.equal(U.safeImageUrl(bad), null);
});
