/**
 * client/js/checkout.js: CHECKOUT SCREEN BEHAVIOUR
 * ----------------------------------------------------------------------------
 * STATE (everything the screen shows is drawn from this object)
 *   associates   list of active salespeople
 *   primaryId    who is ringing up (remembered on this device)
 *   taxRate      from the server
 *   cart[]       { product, qty, associateId, followsPrimary }
 *                followsPrimary = true until someone picks a seller by hand;
 *                those lines move along if "Ringing up" changes
 *   helperIds[]  recognition-only helpers
 *
 * MAIN FLOW (pseudocode)
 *   on load:
 *     get settings + associates from the server
 *     pick the remembered "Ringing up" person (or the first associate)
 *     render()
 *
 *   scan / search:
 *     typing → wait 180 ms → search server → show results with photos
 *     Enter (barcode scanners press Enter) → exact SKU/style match → add to cart
 *
 *   add item:
 *     IF same product already in cart for the same seller → qty + 1
 *     ELSE add a new line credited to "Ringing up"
 *
 *   "Sold by" dropdown on a line:
 *     tap pill → tap name → that line's commission goes to that person
 *     "Give all items to …" → every line goes to that person
 *
 *   render():
 *     result = Commission.calculateSale(cart)     ← the SAME code the server runs
 *     draw lines, commission split, helper list (minus anyone already selling),
 *     subtotal / tax / total
 *
 *   Complete sale:
 *     send { primaryAssociateId, items[{productId, qty, associateId}], helperIds }
 *     (no prices are sent: the server looks them up itself)
 *     show receipt dialog, clear cart
 *
 * SECURITY
 *   Every value from the server is passed through esc() before being placed in
 *   HTML, and image URLs go through safeImageUrl(). The page's Content Security
 *   Policy blocks inline scripts as a second line of defence.
 * ----------------------------------------------------------------------------
 */
(function () {
  'use strict';
  const { money, pct, esc, safeImageUrl, firstLast, avatarHtml: avatar, store, wireSignOut } = window.Utils;
  const $ = (id) => document.getElementById(id);

  const state = {
    associates: [],
    primaryId: null,
    taxRate: 0,
    cart: [],
    helperIds: [],
  };

  const assoc = (id) => state.associates.find((a) => a._id === id);

  function showError(msg) {
    $('errMsg').textContent = msg;
    bootstrap.Toast.getOrCreateInstance($('errToast')).show();
  }

  // ===========================================================================
  // Calculations
  // ===========================================================================
  function calc() {
    if (!state.cart.length) return null;
    return window.Commission.calculateSale(
      state.cart.map((l) => ({
        name: l.product.name,
        priceCents: l.product.priceCents,
        qty: l.qty,
        commissionRate: l.product.commissionRate,
        associateId: l.associateId,
        associateName: assoc(l.associateId)?.name || '',
      })),
      state.taxRate
    );
  }

  const sellerIds = () => new Set(state.cart.map((l) => l.associateId));

  // ===========================================================================
  // Rendering
  // ===========================================================================
  function render() {
    const result = calc();
    const has = state.cart.length > 0;
    const count = state.cart.reduce((n, l) => n + l.qty, 0);

    $('cartCount').textContent = `${count} item${count === 1 ? '' : 's'}`;
    $('emptyCart').classList.toggle('d-none', has);
    ['commissionPanel', 'helpersPanel', 'totalsPanel'].forEach((id) => $(id).classList.toggle('d-none', !has));

    $('cart').innerHTML = state.cart.map((line, i) => lineHtml(line, i, result.lines[i])).join('');
    if (!result) return;

    renderCommissionSplit(result);
    renderHelpers();

    $('subtotal').textContent = money(result.subtotalCents);
    $('taxRateLabel').textContent = `(${pct(state.taxRate)})`;
    $('tax').textContent = money(result.taxCents);
    $('total').textContent = money(result.totalCents);
  }

  function renderCommissionSplit(result) {
    $('commissionList').innerHTML = result.commissions.map((c) => {
      const a = assoc(c.associateId);
      return `<div class="split-row">
        <div>${avatar(a)}${esc(a.name)} <small>· ${c.itemCount} item${c.itemCount === 1 ? '' : 's'} · ${money(c.salesCents)}</small></div>
        <strong>${money(c.commissionCents)}</strong>
      </div>`;
    }).join('');
  }

  function renderHelpers() {
    // Anyone selling an item is already credited, so they drop out of the helper list.
    const sellers = sellerIds();
    state.helperIds = state.helperIds.filter((id) => !sellers.has(id));
    const available = state.associates.filter((a) => !sellers.has(a._id) && !state.helperIds.includes(a._id));

    $('helperMenu').innerHTML = available.length
      ? available.map((a) => `<li><button type="button" class="dropdown-item d-flex align-items-center" data-action="add-helper" data-assoc="${esc(a._id)}">${avatar(a)}${esc(a.name)}</button></li>`).join('')
      : '<li><span class="dropdown-item-text text-body-secondary">Everyone is already on this sale</span></li>';

    $('helperChips').innerHTML = state.helperIds.map((id) => {
      const a = assoc(id);
      return `<span class="helper-chip">${avatar(a)}${esc(a.name)}
        <button type="button" data-action="remove-helper" data-assoc="${esc(id)}" aria-label="Remove ${esc(a.name)}"><i class="bi bi-x-lg"></i></button></span>`;
    }).join('');
  }

  function lineHtml(line, i, calced) {
    const p = line.product;
    const seller = assoc(line.associateId);
    const img = safeImageUrl(p.imageUrl);
    const thumb = img
      ? `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy">`
      : '<i class="bi bi-bag placeholder-icon" aria-hidden="true"></i>';

    const options = state.associates.map((a) => `
      <li><button type="button" class="dropdown-item d-flex align-items-center ${a._id === line.associateId ? 'active' : ''}"
        data-action="assign" data-line="${i}" data-assoc="${esc(a._id)}">${avatar(a)}${esc(a.name)}</button></li>`).join('');

    const applyAll = state.cart.length > 1
      ? `<li><hr class="dropdown-divider"></li>
         <li><button type="button" class="dropdown-item" data-action="assign-all" data-assoc="${esc(line.associateId)}">
           <i class="bi bi-arrows-collapse me-2"></i>Give all items to ${esc(firstLast(seller.name))}</button></li>`
      : '';

    return `<article class="line-item">
      <div class="thumb">${thumb}</div>
      <div>
        <div class="d-flex justify-content-between align-items-start">
          <h2 class="item-name">${esc(p.name)}</h2>
          <button type="button" class="remove-btn" data-action="remove" data-line="${i}" aria-label="Remove ${esc(p.name)}"><i class="bi bi-x-lg"></i></button>
        </div>
        ${p.color ? `<p class="item-meta">Color: ${esc(p.color)}</p>` : ''}
        ${p.size ? `<p class="item-meta">Size: ${esc(p.size)}</p>` : ''}
        ${p.style ? `<p class="item-meta">Style: ${esc(p.style)}</p>` : ''}
        <p class="item-meta">Price: ${money(p.priceCents)}</p>
        <p class="item-meta">Quantity:
          <span class="qty-stepper">
            <button type="button" class="btn btn-outline-secondary btn-sm" data-action="qty" data-line="${i}" data-delta="-1" aria-label="Decrease quantity">−</button>
            <span>${line.qty}</span>
            <button type="button" class="btn btn-outline-secondary btn-sm" data-action="qty" data-line="${i}" data-delta="1" aria-label="Increase quantity">+</button>
          </span>
        </p>
        <p class="item-total">Item Total: ${money(calced.lineTotalCents)}</p>

        <div class="sold-by">
          <span class="text-body-secondary">Sold by</span>
          <div class="dropdown">
            <button type="button" class="btn btn-outline-light dropdown-toggle d-inline-flex align-items-center" data-bs-toggle="dropdown" aria-expanded="false">
              ${avatar(seller)}${esc(firstLast(seller.name))}
            </button>
            <ul class="dropdown-menu">${options}${applyAll}</ul>
          </div>
          <span class="earns">earns ${money(calced.commissionCents)} (${pct(p.commissionRate)})</span>
        </div>
      </div>
    </article>`;
  }

  // ===========================================================================
  // Cart actions (one click handler for the whole page: "event delegation")
  // ===========================================================================
  const MAX_QTY = 99; // matches the server limit

  function addProduct(product) {
    const existing = state.cart.find((l) => l.product._id === product._id && l.associateId === state.primaryId);
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + 1);
    else state.cart.push({ product, qty: 1, associateId: state.primaryId, followsPrimary: true });
    render();
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const i = Number(btn.dataset.line);
    const id = btn.dataset.assoc;
    if (id && !assoc(id)) return; // ignore anything that isn't a known associate

    switch (btn.dataset.action) {
      case 'assign':
        state.cart[i].associateId = id;
        state.cart[i].followsPrimary = false;
        break;
      case 'assign-all':
        state.cart.forEach((l) => { l.associateId = id; l.followsPrimary = false; });
        break;
      case 'qty':
        state.cart[i].qty = Math.min(MAX_QTY, Math.max(1, state.cart[i].qty + Number(btn.dataset.delta)));
        break;
      case 'remove':
        state.cart.splice(i, 1);
        break;
      case 'add-helper':
        if (!state.helperIds.includes(id)) state.helperIds.push(id);
        break;
      case 'remove-helper':
        state.helperIds = state.helperIds.filter((h) => h !== id);
        break;
      default:
        return;
    }
    render();
  });

  $('primarySelect').addEventListener('change', (e) => {
    if (!assoc(e.target.value)) return;
    state.primaryId = e.target.value;
    store.set('raltherin.primaryId', state.primaryId);
    state.cart.forEach((l) => { if (l.followsPrimary) l.associateId = state.primaryId; });
    render();
  });

  // ===========================================================================
  // Product search / barcode scan
  // ===========================================================================
  let searchTimer;
  let searchSeq = 0; // ignore slow, out-of-date responses
  let results = [];
  const resultsBox = $('searchResults');
  const hideResults = () => resultsBox.classList.add('d-none');

  async function runSearch(text) {
    const seq = ++searchSeq;
    const found = text ? await window.Api.searchProducts(text) : [];
    if (seq !== searchSeq) return results;
    results = found;

    if (!results.length) {
      resultsBox.innerHTML = text ? '<div class="list-group-item text-body-secondary">No matching items</div>' : '';
    } else {
      resultsBox.innerHTML = results.map((p, idx) => {
        const img = safeImageUrl(p.imageUrl);
        const details = [p.color, p.size && `Size ${p.size}`, p.style].filter(Boolean).join(' · ');
        return `<button type="button" class="list-group-item list-group-item-action d-flex align-items-center gap-3" data-result="${idx}">
          <span class="result-thumb">${img ? `<img src="${esc(img)}" alt="">` : '<i class="bi bi-bag"></i>'}</span>
          <span class="flex-grow-1"><span class="serif fs-5">${esc(p.name)}</span><br>
            <small class="text-body-secondary">${esc(details)}</small></span>
          <span>${money(p.priceCents)}</span>
        </button>`;
      }).join('');
    }
    resultsBox.classList.toggle('d-none', !text);
    return results;
  }

  $('productSearch').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const text = e.target.value.trim();
    searchTimer = setTimeout(() => runSearch(text).catch((err) => showError(err.message)), 180);
  });

  // Barcode scanners type the code then press Enter: add the exact (or only) match straight away.
  $('productSearch').addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    clearTimeout(searchTimer);
    const text = e.target.value.trim();
    if (!text) return;
    try {
      const found = await runSearch(text);
      const lower = text.toLowerCase();
      const exact = found.find((p) => [p.sku, p.style].some((f) => (f || '').toLowerCase() === lower));
      const pick = exact || (found.length === 1 ? found[0] : null);
      if (pick) { addProduct(pick); e.target.value = ''; hideResults(); }
    } catch (err) { showError(err.message); }
  });

  resultsBox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-result]');
    if (!b) return;
    addProduct(results[Number(b.dataset.result)]);
    $('productSearch').value = '';
    hideResults();
    $('productSearch').focus();
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#searchResults, #productSearch')) hideResults(); });

  // ===========================================================================
  // Complete sale
  // ===========================================================================
  $('completeBtn').addEventListener('click', async () => {
    const btn = $('completeBtn');
    btn.disabled = true; // prevents double-submits
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Saving…';
    try {
      const sale = await window.Api.createSale({
        primaryAssociateId: state.primaryId,
        items: state.cart.map((l) => ({ productId: l.product._id, qty: l.qty, associateId: l.associateId })),
        helperIds: state.helperIds,
      });

      $('doneBody').innerHTML = `
        <p class="mb-1 text-body-secondary">Receipt <strong class="text-body">${esc(sale.receiptNo)}</strong></p>
        <p class="fs-4 mb-3">${money(sale.totalCents)}</p>
        <div class="panel-label">Commission</div>
        ${sale.commissions.map((c) => `<div class="d-flex justify-content-between"><span>${esc(c.associateName)}</span><span>${money(c.commissionCents)}</span></div>`).join('')}
        ${sale.helpers.length ? `<div class="panel-label mt-3">Thanks for helping</div><p class="mb-0">${sale.helpers.map((h) => esc(h.associateName)).join(', ')}</p>` : ''}`;
      bootstrap.Modal.getOrCreateInstance($('doneModal')).show();

      state.cart = [];
      state.helperIds = [];
      render();
    } catch (err) {
      showError(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Complete sale';
    }
  });

  // ===========================================================================
  // Start-up
  // ===========================================================================
  wireSignOut();

  (async function init() {
    try {
      const [settings, associates] = await Promise.all([window.Api.settings(), window.Api.associates()]);
      state.taxRate = settings.taxRate;
      state.associates = associates;
      if (settings.role !== 'manager') $('reportsLink').classList.add('d-none');
      if (!associates.length) throw new Error('No associates yet. A manager can run "npm run seed" or add associates.');

      const saved = store.get('raltherin.primaryId');
      state.primaryId = associates.some((a) => a._id === saved) ? saved : associates[0]._id;
      $('primarySelect').innerHTML = associates.map((a) =>
        `<option value="${esc(a._id)}" ${a._id === state.primaryId ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
      render();
    } catch (err) {
      showError(err.message);
    }
  })();
})();
