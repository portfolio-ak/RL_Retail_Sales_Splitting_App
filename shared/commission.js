/**
 * shared/commission.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   The ONE place commission, subtotal, tax and total are calculated.
 *   Used by the server (to save the sale) and by the browser (to preview it),
 *   so the number on the screen always matches the number that gets paid.
 *
 * MONEY RULE
 *   All money is in whole cents (integers). $172.50 is 17250. This avoids
 *   floating-point errors such as 0.1 + 0.2 = 0.30000000000000004.
 *
 * PSEUDOCODE
 *   calculateSale(items, taxRate):
 *     IF no items → error
 *     subtotal = 0
 *     totalsPerAssociate = empty map
 *     FOR each item:
 *         check qty is a whole number ≥ 1, price ≥ 0, rate between 0 and 1,
 *               and a salesperson is assigned
 *         lineTotal  = price × qty
 *         commission = round(lineTotal × item's commission rate)
 *         subtotal  += lineTotal
 *         add lineTotal, commission and qty to that salesperson's running totals
 *     tax   = round(subtotal × taxRate)
 *     total = subtotal + tax
 *     RETURN lines, subtotal, tax, total, and per-salesperson totals
 *            (highest commission first)
 * ----------------------------------------------------------------------------
 */
(function (root) {
  function calculateSale(items, taxRate = 0) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('A sale needs at least one item.');
    }

    const byAssociate = new Map();
    let subtotalCents = 0;

    const lines = items.map((item, i) => {
      const qty = Number(item.qty);
      const priceCents = Number(item.priceCents);
      const rate = Number(item.commissionRate);

      if (!Number.isInteger(qty) || qty < 1) throw new Error(`Line ${i + 1}: quantity must be a whole number of at least 1.`);
      if (!Number.isInteger(priceCents) || priceCents < 0) throw new Error(`Line ${i + 1}: invalid price.`);
      if (!(rate >= 0 && rate <= 1)) throw new Error(`Line ${i + 1}: commission rate must be between 0 and 1.`);
      if (!item.associateId) throw new Error(`Line ${i + 1} ("${item.name}") has no salesperson assigned.`);

      const lineTotalCents = priceCents * qty;
      const commissionCents = Math.round(lineTotalCents * rate);
      subtotalCents += lineTotalCents;

      const key = String(item.associateId);
      const entry = byAssociate.get(key) || {
        associateId: item.associateId,
        associateName: item.associateName,
        salesCents: 0,
        commissionCents: 0,
        itemCount: 0,
      };
      entry.salesCents += lineTotalCents;
      entry.commissionCents += commissionCents;
      entry.itemCount += qty;
      byAssociate.set(key, entry);

      return { ...item, qty, priceCents, commissionRate: rate, lineTotalCents, commissionCents };
    });

    const taxCents = Math.round(subtotalCents * taxRate);
    return {
      lines,
      subtotalCents,
      taxCents,
      totalCents: subtotalCents + taxCents,
      commissions: [...byAssociate.values()].sort((a, b) => b.commissionCents - a.commissionCents),
    };
  }

  const api = { calculateSale };

  // Works in both places: Node (require) and the browser (window.Commission).
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Commission = api;
})(typeof window !== 'undefined' ? window : globalThis);
