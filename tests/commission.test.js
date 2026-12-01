/**
 * tests/commission.test.js: the money math in shared/commission.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateSale } = require('../shared/commission');

const pant = { name: 'Pant', priceCents: 17250, commissionRate: 0.06 };
const vest = { name: 'Vest', priceCents: 11250, commissionRate: 0.06 };
const coat = { name: 'Coat', priceCents: 34900, commissionRate: 0.08 };

test('each item credits only its own salesperson', () => {
  const r = calculateSale([
    { ...pant, qty: 1, associateId: 'maya', associateName: 'Maya' },
    { ...vest, qty: 1, associateId: 'maya', associateName: 'Maya' },
    { ...coat, qty: 1, associateId: 'jordan', associateName: 'Jordan' },
  ], 0.0825);

  assert.equal(r.subtotalCents, 63400);
  assert.equal(r.taxCents, 5231); // 634.00 × 8.25% = 52.305 → 52.31
  assert.equal(r.totalCents, 68631);
  const maya = r.commissions.find((c) => c.associateId === 'maya');
  const jordan = r.commissions.find((c) => c.associateId === 'jordan');
  assert.equal(maya.commissionCents, 1035 + 675);
  assert.equal(jordan.commissionCents, 2792);
  assert.equal(maya.itemCount, 2);
  assert.equal(r.commissions[0].associateId, 'jordan', 'highest commission first');
});

test('quantity multiplies line total and commission', () => {
  const r = calculateSale([{ ...vest, qty: 3, associateId: 'a', associateName: 'A' }]);
  assert.equal(r.lines[0].lineTotalCents, 33750);
  assert.equal(r.lines[0].commissionCents, 2025);
});

test('rejects bad input', () => {
  assert.throws(() => calculateSale([]), /at least one item/);
  assert.throws(() => calculateSale([{ ...pant, qty: 0, associateId: 'a' }]), /quantity/);
  assert.throws(() => calculateSale([{ ...pant, qty: 1.5, associateId: 'a' }]), /quantity/);
  assert.throws(() => calculateSale([{ ...pant, qty: 1 }]), /no salesperson/);
  assert.throws(() => calculateSale([{ ...pant, commissionRate: 2, qty: 1, associateId: 'a' }]), /commission rate/);
});
