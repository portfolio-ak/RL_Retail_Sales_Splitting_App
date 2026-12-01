/**
 * server/routes/auth.js   →   /api/auth
 * ----------------------------------------------------------------------------
 * POST /login   { code }  → sets the session cookie, returns { role }
 * POST /logout            → clears the session cookie
 * GET  /me                → { role } if signed in, else 401
 *
 * The login route has its own strict rate limit (see security.js) so access
 * codes cannot be guessed by brute force.
 * ----------------------------------------------------------------------------
 */
const router = require('express').Router();
const { roleForCode, startSession, endSession, readSession } = require('../middleware/auth');
const { loginLimiter } = require('../middleware/security');

router.post('/login', loginLimiter, (req, res) => {
  const role = roleForCode(req.body?.code);
  if (!role) return res.status(401).json({ error: 'That access code is not valid.' });
  startSession(res, role);
  res.json({ role });
});

router.post('/logout', (req, res) => {
  endSession(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const session = readSession(req);
  if (!session) return res.status(401).json({ error: 'Please sign in.' });
  res.json(session);
});

module.exports = router;
