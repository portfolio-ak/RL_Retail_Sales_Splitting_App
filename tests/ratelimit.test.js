/**
 * tests/ratelimit.test.js: sign-in brute-force protection
 * (own file so the lock-out doesn't affect other tests)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { app, request } = require('./helpers');

test('locks out after 10 failed sign-in attempts', async () => {
  const statuses = [];
  for (let i = 0; i < 11; i++) statuses.push((await request(app).post('/api/auth/login').send({ code: 'wrong' })).status);
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
  assert.equal(statuses[10], 429);
});
