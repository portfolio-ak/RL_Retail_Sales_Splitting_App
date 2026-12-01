/**
 * tests/sales.test.js: POST /api/sales end to end (database faked)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { data, saved, signedIn, id } = require('./helpers');
const { maya, jordan, priya, pant, coat } = data;
const sid = (o) => String(o._id);

test('splits commission per item, keeps helpers commission-free, ignores client prices', async () => {
  const agent = await signedIn('register');
  const res = await agent.post('/api/sales').send({
    primaryAssociateId: sid(maya),
    items: [
      { productId: sid(pant), qty: 1, associateId: sid(maya), priceCents: 1 },
      { productId: sid(coat), qty: 1, associateId: sid(jordan) },
    ],
    helperIds: [sid(priya), sid(jordan), sid(priya)], // Jordan already earns → dropped; Priya de-duplicated
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const sale = saved.at(-1);
  assert.equal(sale.subtotalCents, 52150);
  assert.deepEqual(sale.commissions.map((c) => [c.associateName, c.commissionCents]),
    [['Jordan Ellis', 2792], ['Maya Thompson', 1035]]);
  assert.deepEqual(sale.helpers.map((h) => h.associateName), ['Priya Nair']);
  assert.equal(sale.createdByRole, 'register');
  assert.match(sale.receiptNo, /^R-\d{8}-[A-Z0-9]{8}$/);
});

const post = async (body) => (await signedIn('register')).post('/api/sales').send(body);

test('rejects a line with no salesperson', async () => {
  const res = await post({ primaryAssociateId: sid(maya), items: [{ productId: sid(pant), qty: 1 }] });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /who sold/);
});

test('rejects unknown / inactive salesperson', async () => {
  const res = await post({ primaryAssociateId: sid(maya), items: [{ productId: sid(pant), qty: 1, associateId: String(id()) }] });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /not active/);
});

test('rejects bad quantities and oversized carts', async () => {
  for (const qty of [0, -1, 1.5, 100, '2']) {
    const res = await post({ primaryAssociateId: sid(maya), items: [{ productId: sid(pant), qty, associateId: sid(maya) }] });
    assert.equal(res.status, 400, `qty ${qty}`);
  }
  const many = Array.from({ length: 101 }, () => ({ productId: sid(pant), qty: 1, associateId: sid(maya) }));
  assert.equal((await post({ primaryAssociateId: sid(maya), items: many })).status, 400);
});

test('rejects an empty cart', async () => {
  assert.equal((await post({ primaryAssociateId: sid(maya), items: [] })).status, 400);
});
