/**
 * server/routes/associates.js   →   /api/associates
 * ----------------------------------------------------------------------------
 * GET   /        any signed-in device: active associates, A→Z (fills dropdowns)
 * GET   /?all=true  manager: include inactive associates
 * POST  /        manager: add an associate { name, employeeId }
 * PATCH /:id     manager: rename or deactivate { name?, active? }
 *
 * Only whitelisted fields are copied from the request body, so a caller cannot
 * set fields they shouldn't (mass-assignment protection).
 * ----------------------------------------------------------------------------
 */
const router = require('express').Router();
const Associate = require('../models/Associate');
const { requireRole } = require('../middleware/auth');
const { badRequest } = require('../middleware/errorHandler');
const { isObjectId, cleanString } = require('../utils/validate');

router.get('/', requireRole('register'), async (req, res, next) => {
  try {
    const includeInactive = req.query.all === 'true' && req.session.role === 'manager';
    const filter = includeInactive ? {} : { active: true };
    res.json(await Associate.find(filter).select('name employeeId active').sort({ name: 1 }).lean());
  } catch (err) { next(err); }
});

router.post('/', requireRole('manager'), async (req, res, next) => {
  try {
    const name = cleanString(req.body.name, { max: 80 });
    const employeeId = cleanString(req.body.employeeId, { max: 40 });
    if (!name || !employeeId) throw badRequest('Name and employee ID are required.');
    res.status(201).json(await Associate.create({ name, employeeId }));
  } catch (err) { next(err); }
});

router.patch('/:id', requireRole('manager'), async (req, res, next) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(404).json({ error: 'Associate not found.' });
    const update = {};
    if (req.body.name !== undefined) {
      update.name = cleanString(req.body.name, { max: 80 });
      if (!update.name) throw badRequest('Name cannot be empty.');
    }
    if (req.body.active !== undefined) {
      if (typeof req.body.active !== 'boolean') throw badRequest('"active" must be true or false.');
      update.active = req.body.active;
    }
    const doc = await Associate.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Associate not found.' });
    res.json(doc);
  } catch (err) { next(err); }
});

module.exports = router;
