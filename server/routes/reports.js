/**
 * server/routes/reports.js   →   /api/reports   (manager only)
 * ----------------------------------------------------------------------------
 * GET /commissions?from=YYYY-MM-DD&to=YYYY-MM-DD   commission per associate
 * GET /helpers?from=...&to=...                     helper recognition counts
 *
 * PSEUDOCODE (commissions)
 *   range = from..to (defaults to this month; "to" includes the whole day)
 *   take every sale in range
 *   split each sale into its per-associate commission rows
 *   group by associate → sum sales, commission, items, number of sales
 *   sort by commission, highest first
 * ----------------------------------------------------------------------------
 */
const router = require('express').Router();
const Sale = require('../models/Sale');
const { requireRole } = require('../middleware/auth');
const { badRequest } = require('../middleware/errorHandler');

router.use(requireRole('manager'));

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

function dateRange(query) {
  const now = new Date();
  let from = new Date(now.getFullYear(), now.getMonth(), 1);
  let to = now;
  if (query.from !== undefined) {
    if (typeof query.from !== 'string' || !DATE_RX.test(query.from)) throw badRequest('"from" must be a date like 2026-11-01.');
    from = new Date(`${query.from}T00:00:00`);
  }
  if (query.to !== undefined) {
    if (typeof query.to !== 'string' || !DATE_RX.test(query.to)) throw badRequest('"to" must be a date like 2026-11-30.');
    to = new Date(`${query.to}T23:59:59.999`);
  }
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw badRequest('Invalid date.');
  if (from > to) throw badRequest('"from" must be before "to".');
  return { $gte: from, $lte: to };
}

router.get('/commissions', async (req, res, next) => {
  try {
    const rows = await Sale.aggregate([
      { $match: { createdAt: dateRange(req.query) } },
      { $unwind: '$commissions' },
      {
        $group: {
          _id: '$commissions.associate',
          associateName: { $last: '$commissions.associateName' },
          salesCents: { $sum: '$commissions.salesCents' },
          commissionCents: { $sum: '$commissions.commissionCents' },
          itemCount: { $sum: '$commissions.itemCount' },
          saleCount: { $sum: 1 },
        },
      },
      { $sort: { commissionCents: -1 } },
    ]);
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/helpers', async (req, res, next) => {
  try {
    const rows = await Sale.aggregate([
      { $match: { createdAt: dateRange(req.query) } },
      { $unwind: '$helpers' },
      {
        $group: {
          _id: '$helpers.associate',
          associateName: { $last: '$helpers.associateName' },
          assists: { $sum: 1 },
          assistedSalesCents: { $sum: '$totalCents' },
        },
      },
      { $sort: { assists: -1 } },
    ]);
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
