/**
 * client/js/utils.js: SMALL HELPERS USED BY EVERY PAGE
 * ----------------------------------------------------------------------------
 * Exposes window.Utils:
 *   money(cents)       17250 → "$172.50"
 *   pct(rate)          0.06  → "6%"
 *   esc(text)          escapes < > & " ' so text from the server can never become HTML
 *                      (main defence against cross-site scripting / XSS)
 *   safeImageUrl(url)  only allows /images/... , https://... (and inline SVG in the demo)
 *   avatarHtml(person) coloured initials bubble
 *   firstLast(name)    "Maya Thompson" → "Maya T."
 *   store.get/set      localStorage wrapped in try/catch (private mode can throw)
 *   safeNext(path)     only allows redirects to a page on THIS site (blocks open redirects)
 *   wireSignOut()      hooks up the sign-out button in the top bar
 * ----------------------------------------------------------------------------
 */
(function () {
  'use strict';

  const money = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const pct = (rate) => `${+(rate * 100).toFixed(2)}%`;

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

  function safeImageUrl(url) {
    if (typeof url !== 'string') return null;
    if (/^\/images\/[A-Za-z0-9/_.-]+$/.test(url) && !url.includes('..')) return url;
    if (/^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/.test(url)) return url; // standalone demo only
    try { return new URL(url).protocol === 'https:' ? url : null; } catch { return null; }
  }

  const initials = (name) => String(name).split(/\s+/).map((p) => p[0] || '').slice(0, 2).join('').toUpperCase();
  const firstLast = (name) => {
    const parts = String(name).trim().split(/\s+/);
    return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
  };
  // Same id → same colour every time.
  const avatarClass = (id) => 'avatar-c' + ([...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 8);
  const avatarHtml = (a) => `<span class="avatar ${avatarClass(a._id)}" aria-hidden="true">${esc(initials(a.name))}</span>`;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  };

  /** Return a same-site path like "/reports", or "/" for anything suspicious ("//evil.com", "https://..."). */
  function safeNext(path) {
    return typeof path === 'string' && /^\/(?!\/)[A-Za-z0-9/_.-]*$/.test(path) ? path : '/';
  }

  function wireSignOut() {
    const btn = document.getElementById('signOutBtn');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      try { await window.Api.logout(); } finally { window.location.href = '/login'; }
    });
  }

  window.Utils = { money, pct, esc, safeImageUrl, initials, firstLast, avatarHtml, store, safeNext, wireSignOut };
})();
