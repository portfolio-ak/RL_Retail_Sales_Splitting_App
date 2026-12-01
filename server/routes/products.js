/**
 * server/routes/products.js   →   /api/products
 * ----------------------------------------------------------------------------
 * GET  /?q=wool   any signed-in device: search active products by SKU, style # or name
 * POST /          manager: add a product
 *
 * PSEUDOCODE (search)
 *   q = trimmed search text, max 50 characters
 *   escape q so characters like . * ( are treated literally (no regex injection)
 *   find active products whose sku, style or name contains q (case-insensitive)
 *   return at most 20, A→Z
 * ----------------------------------------------------------------------------
 */
const router = require('express').Router();
const Product = require('../models/Product');
const { requireRole } = require('../middleware/auth');
const { badRequest } = require('../middleware/errorHandler');
const { escapeRegex, cleanString } = require('../utils/validate');

router.get('/', requireRole('register'), async (req, res, next) => {
  try {
    const q = cleanString(req.query.q, { max: 50 });
    const filter = { active: true };
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ sku: rx }, { name: rx }, { style: rx }];
    }
    res.json(await Product.find(filter).sort({ name: 1 }).limit(20).lean());
  } catch (err) { next(err); }
});

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const b = req.body;
    const doc = {
      sku: cleanString(b.sku, { max: 40 }),
      name: cleanString(b.name, { max: 120 }),
      category: cleanString(b.category, { max: 60 }),
      color: cleanString(b.color, { max: 60 }),
      size: cleanString(b.size, { max: 20 }),
      style: cleanString(b.style, { max: 40 }),
      imageUrl: cleanString(b.imageUrl, { max: 500 }),
      priceCents: b.priceCents,
      commissionRate: b.commissionRate,
    };
    if (!doc.sku || !doc.name) throw badRequest('SKU and name are required.');
    if (!Number.isInteger(doc.priceCents)) throw badRequest('priceCents must be a whole number of cents.');
    if (typeof doc.commissionRate !== 'number') throw badRequest('commissionRate must be a number between 0 and 1.');
    res.status(201).json(await Product.create(doc));
  } catch (err) { next(err); }
});

module.exports = router;
