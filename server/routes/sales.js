/**
 * server/routes/sales.js   →   /api/sales
 * ----------------------------------------------------------------------------
 * POST /           any signed-in device: complete a sale
 * GET  /           manager: recent sales
 * GET  /:id        manager: one sale
 *
 * REQUEST BODY (POST)
 *   {
 *     primaryAssociateId: "<id>",                    who is ringing up
 *     items: [{ productId, qty, associateId }],      associateId = who earns commission on that line
 *     helperIds: ["<id>", ...],                      recognition only
 *     customerNote: "optional"
 *   }
 *
 * PSEUDOCODE (POST)
 *   validate shape: ids are real ids, 1–100 items, qty 1–99, ≤ 20 helpers
 *   load the products and associates from the DATABASE
 *       (prices and commission rates sent by the browser are ignored on purpose,
 *        so nobody can change what they are paid by editing the page)
 *   reject if any product or associate is missing or inactive
 *   result = calculateSale(lines, TAX_RATE)          ← shared/commission.js
 *   helpers = unique helperIds MINUS anyone already earning commission on this sale
 *   save the sale with a random receipt number
 *   return the saved sale
 * ----------------------------------------------------------------------------
 */
const crypto = require('crypto');
const { trusted } = require('mongoose');
const router = require('express').Router();
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const Associate = require('../models/Associate');
const { calculateSale } = require('../../shared/commission');
const { requireRole } = require('../middleware/auth');
const { badRequest } = require('../middleware/errorHandler');
const { isObjectId, cleanString } = require('../utils/validate');
const config = require('../config');

const MAX_ITEMS = 100;
const MAX_QTY = 99;
const MAX_HELPERS = 20;

/** e.g. R-20261201-7K2QX9MD (date + 8 cryptographically random characters). */
function receiptNumber() {
  const ymd = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(6).toString('base64url').toUpperCase().replace(/[-_]/g, 'X').slice(0, 8);
  return `R-${ymd}-${rand}`;
}

router.post('/', requireRole('register'), async (req, res, next) => {
  try {
    const { primaryAssociateId, items, helperIds = [], customerNote } = req.body || {};

    // ---- 1. Validate the shape of the request ---------------------------------
    if (!isObjectId(primaryAssociateId)) throw badRequest('Choose who is ringing up this sale.');
    if (!Array.isArray(items) || items.length === 0) throw badRequest('The cart is empty.');
    if (items.length > MAX_ITEMS) throw badRequest(`A sale can have at most ${MAX_ITEMS} lines.`);
    if (!Array.isArray(helperIds) || helperIds.length > MAX_HELPERS) throw badRequest(`Add at most ${MAX_HELPERS} helpers.`);
    if (!helperIds.every(isObjectId)) throw badRequest('One of the helpers is not recognized.');

    items.forEach((it, i) => {
      if (!it || typeof it !== 'object') throw badRequest(`Line ${i + 1} is invalid.`);
      if (!isObjectId(it.productId)) throw badRequest(`Line ${i + 1}: unknown product.`);
      if (!isObjectId(it.associateId)) throw badRequest(`Line ${i + 1}: choose who sold this item.`);
      if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > MAX_QTY) {
        throw badRequest(`Line ${i + 1}: quantity must be between 1 and ${MAX_QTY}.`);
      }
    });

    // ---- 2. Load trusted data from the database -------------------------------
    const productIds = [...new Set(items.map((i) => i.productId))];
    const associateIds = [...new Set([primaryAssociateId, ...items.map((i) => i.associateId), ...helperIds])];

    // trusted() marks $in as written by us (not by the user); sanitizeFilter
    // would otherwise neutralise it. The ids inside were validated above.
    const [products, associates] = await Promise.all([
      Product.find({ _id: trusted({ $in: productIds }), active: true }).lean(),
      Associate.find({ _id: trusted({ $in: associateIds }), active: true }).lean(),
    ]);
    const productMap = new Map(products.map((p) => [String(p._id), p]));
    const assocMap = new Map(associates.map((a) => [String(a._id), a]));

    const primary = assocMap.get(primaryAssociateId);
    if (!primary) throw badRequest('The associate ringing up this sale is not active.');

    const calcItems = items.map((it, i) => {
      const p = productMap.get(it.productId);
      const a = assocMap.get(it.associateId);
      if (!p) throw badRequest(`Line ${i + 1}: product is not available.`);
      if (!a) throw badRequest(`Line ${i + 1}: that salesperson is not active.`);
      return {
        product: p._id,
        sku: p.sku,
        name: p.name,
        color: p.color,
        size: p.size,
        style: p.style,
        imageUrl: p.imageUrl,
        priceCents: p.priceCents,
        qty: it.qty,
        commissionRate: p.commissionRate,
        associateId: a._id,
        associateName: a.name,
      };
    });

    // ---- 3. Calculate (shared code, same as the screen preview) ---------------
    let result;
    try {
      result = calculateSale(calcItems, config.taxRate);
    } catch (e) {
      throw badRequest(e.message);
    }

    // ---- 4. Helpers: recognition only, no double counting ---------------------
    const commissioned = new Set(result.commissions.map((c) => String(c.associateId)));
    const helpers = [...new Set(helperIds)]
      .filter((id) => !commissioned.has(id))
      .map((id) => {
        const a = assocMap.get(id);
        if (!a) throw badRequest('One of the helpers is not active.');
        return { associate: a._id, associateName: a.name };
      });

    // ---- 5. Save ---------------------------------------------------------------
    const sale = await Sale.create({
      receiptNo: receiptNumber(),
      primaryAssociate: primary._id,
      primaryAssociateName: primary.name,
      lines: result.lines.map(({ associateId, ...l }) => ({ ...l, associate: associateId })),
      commissions: result.commissions.map(({ associateId, ...c }) => ({ ...c, associate: associateId })),
      helpers,
      subtotalCents: result.subtotalCents,
      taxRate: config.taxRate,
      taxCents: result.taxCents,
      totalCents: result.totalCents,
      customerNote: cleanString(customerNote, { max: 500 }),
      createdByRole: req.session.role,
    });

    res.status(201).json(sale);
  } catch (err) { next(err); }
});

router.get('/', requireRole('manager'), async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 200);
    res.json(await Sale.find().sort({ createdAt: -1 }).limit(limit).lean());
  } catch (err) { next(err); }
});

router.get('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(404).json({ error: 'Sale not found.' });
    const sale = await Sale.findById(req.params.id).lean();
    if (!sale) return res.status(404).json({ error: 'Sale not found.' });
    res.json(sale);
  } catch (err) { next(err); }
});

module.exports = router;
