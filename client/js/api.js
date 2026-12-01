/**
 * client/js/api.js: TALKS TO THE SERVER
 * ----------------------------------------------------------------------------
 * Exposes window.Api with one function per server endpoint.
 *
 * PSEUDOCODE (every call)
 *   send JSON to /api/... (cookies are sent automatically, same site only)
 *   IF server says 401 "please sign in" → go to /login and come back afterwards
 *   IF any other error → throw it with the server's friendly message
 *   ELSE return the JSON
 *
 * DEMO MODE
 *   When window.RALTHERIN_DEMO exists (only in the standalone preview file built
 *   by scripts/build-demo.js), calls are answered from sample data in memory
 *   instead of the server. The real app never defines RALTHERIN_DEMO.
 * ----------------------------------------------------------------------------
 */
(function () {
  'use strict';

  async function http(method, url, body) {
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && !url.startsWith('/api/auth/')) {
      const here = window.location.pathname;
      window.location.href = '/login?next=' + encodeURIComponent(here);
      throw new Error('Please sign in.');
    }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const q = encodeURIComponent;
  const httpApi = {
    me: () => http('GET', '/api/auth/me'),
    login: (code) => http('POST', '/api/auth/login', { code }),
    logout: () => http('POST', '/api/auth/logout', {}),
    settings: () => http('GET', '/api/settings'),
    associates: () => http('GET', '/api/associates'),
    searchProducts: (text) => http('GET', `/api/products?q=${q(text)}`),
    createSale: (payload) => http('POST', '/api/sales', payload),
    commissionReport: (from, to) => http('GET', `/api/reports/commissions?from=${q(from)}&to=${q(to)}`),
    helperReport: (from, to) => http('GET', `/api/reports/helpers?from=${q(from)}&to=${q(to)}`),
  };

  // ---- Demo adapter (standalone preview only) -----------------------------------
  function demoApi(demo) {
    const sales = [];
    const byId = (list, id) => list.find((x) => x._id === id);
    const reply = (v) => new Promise((r) => setTimeout(() => r(v), 80));
    return {
      me: () => reply({ role: 'manager' }),
      login: () => reply({ role: 'manager' }),
      logout: () => reply({ ok: true }),
      settings: () => reply({ taxRate: demo.taxRate, role: 'manager' }),
      associates: () => reply(demo.associates),
      searchProducts: (text) => {
        const s = text.toLowerCase();
        return reply(demo.products.filter((p) => [p.sku, p.name, p.style].some((f) => (f || '').toLowerCase().includes(s))));
      },
      createSale: (payload) => {
        const items = payload.items.map((it) => {
          const p = byId(demo.products, it.productId);
          const a = byId(demo.associates, it.associateId);
          return { ...p, qty: it.qty, associateId: a._id, associateName: a.name };
        });
        const r = window.Commission.calculateSale(items, demo.taxRate);
        const commissioned = new Set(r.commissions.map((c) => c.associateId));
        const sale = {
          receiptNo: 'R-DEMO-' + String(sales.length + 1).padStart(4, '0'),
          ...r,
          helpers: payload.helperIds.filter((id) => !commissioned.has(id))
            .map((id) => ({ associate: id, associateName: byId(demo.associates, id).name })),
        };
        sales.push(sale);
        return reply(sale);
      },
      commissionReport: () => reply([]),
      helperReport: () => reply([]),
    };
  }

  window.Api = window.RALTHERIN_DEMO ? demoApi(window.RALTHERIN_DEMO) : httpApi;
})();
