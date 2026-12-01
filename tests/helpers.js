/**
 * tests/helpers.js
 * ----------------------------------------------------------------------------
 * Lets the API tests run WITHOUT MongoDB by swapping the database calls the
 * routes use for in-memory fakes, and provides signed-in test clients.
 * ----------------------------------------------------------------------------
 */
process.env.NODE_ENV = 'test';
process.env.REGISTER_CODE = 'test-register-code';
process.env.MANAGER_CODE = 'test-manager-code';
process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough-123';

const { Types } = require('mongoose');
const request = require('supertest');
const Product = require('../server/models/Product');
const Associate = require('../server/models/Associate');
const Sale = require('../server/models/Sale');
const app = require('../server/app');

const id = () => new Types.ObjectId();
const data = {
  maya: { _id: id(), name: 'Maya Thompson', active: true },
  jordan: { _id: id(), name: 'Jordan Ellis', active: true },
  priya: { _id: id(), name: 'Priya Nair', active: true },
  pant: { _id: id(), sku: 'PNT', name: 'Pant', priceCents: 17250, commissionRate: 0.06, active: true },
  coat: { _id: id(), sku: 'COT', name: 'Coat', priceCents: 34900, commissionRate: 0.08, active: true },
};

/** A fake Mongoose query: supports .select().sort().limit().lean() chains. */
function fakeQuery(rows) {
  const q = { select: () => q, sort: () => q, limit: () => q, lean: async () => rows };
  return q;
}
function filterRows(rows, f = {}) {
  let out = rows;
  if (f._id && f._id.$in) out = out.filter((r) => f._id.$in.map(String).includes(String(r._id)));
  if (f.active) out = out.filter((r) => r.active);
  return out;
}

const saved = [];
Product.find = (f) => fakeQuery(filterRows([data.pant, data.coat], f));
Associate.find = (f) => fakeQuery(filterRows([data.maya, data.jordan, data.priya], f));
Sale.create = async (doc) => { saved.push(doc); return doc; };
Sale.aggregate = async () => [];

/** Returns a supertest agent that is signed in with the given role. */
async function signedIn(role) {
  const agent = request.agent(app);
  const code = role === 'manager' ? process.env.MANAGER_CODE : process.env.REGISTER_CODE;
  const res = await agent.post('/api/auth/login').send({ code });
  if (res.status !== 200) throw new Error('login failed in test setup');
  return agent;
}

module.exports = { app, request, data, saved, signedIn, id };
