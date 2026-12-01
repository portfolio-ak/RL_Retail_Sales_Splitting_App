/**
 * server/routes/settings.js   →   /api/settings
 * ----------------------------------------------------------------------------
 * GET /   any signed-in device: settings the checkout screen needs, so it shows
 *         the same tax rate the server will charge.
 * ----------------------------------------------------------------------------
 */
const router = require('express').Router();
const { requireRole } = require('../middleware/auth');
const config = require('../config');

router.get('/', requireRole('register'), (req, res) => {
  res.json({ taxRate: config.taxRate, role: req.session.role });
});

module.exports = router;
