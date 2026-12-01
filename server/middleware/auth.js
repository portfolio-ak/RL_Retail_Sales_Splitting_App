/**
 * server/middleware/auth.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   Sign-in for the store. Each device signs in once with an access code and
 *   receives a session cookie that says which role it has.
 *
 * ROLES
 *   register → ring up sales
 *   manager  → register abilities + reports + add/edit associates and products
 *
 * HOW THE COOKIE IS PROTECTED
 *   signed     HMAC-signed with SESSION_SECRET, so any edit in the browser is detected.
 *   httpOnly   page JavaScript cannot read it, so XSS cannot steal it.
 *   sameSite   'strict': the browser never sends it on requests started by other sites.
 *   secure     only sent over HTTPS (in production).
 *   expiry     stored inside the cookie and checked on the server, not just in the browser.
 *
 * PSEUDOCODE (sign-in)
 *   given code
 *   IF code matches MANAGER_CODE (constant-time compare)  → role = manager
 *   ELSE IF code matches REGISTER_CODE                    → role = register
 *   ELSE                                                   → 401
 *   set signed cookie { role, expiresAt }
 *
 * PSEUDOCODE (every protected request)
 *   read signed cookie → IF missing, tampered or expired → 401
 *   IF route needs manager and role is register → 403
 *   attach req.session = { role } and continue
 * ----------------------------------------------------------------------------
 */
const crypto = require('crypto');
const config = require('../config');

const COOKIE_NAME = 'rc_session';
const ROLE_RANK = { register: 1, manager: 2 };

// Constant-time comparison. Hashing first makes both inputs the same length, so the
// comparison time reveals nothing about how many characters were correct.
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function roleForCode(code) {
  if (typeof code !== 'string' || code.length === 0 || code.length > 200) return null;
  // Check both every time so response timing doesn't reveal which code was close.
  const isManager = safeEqual(code, config.managerCode);
  const isRegister = safeEqual(code, config.registerCode);
  if (isManager) return 'manager';
  if (isRegister) return 'register';
  return null;
}

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: config.isProduction,
  signed: true,
  path: '/',
  maxAge: config.sessionHours * 60 * 60 * 1000,
});

function startSession(res, role) {
  const value = JSON.stringify({ role, exp: Date.now() + config.sessionHours * 3600 * 1000 });
  res.cookie(COOKIE_NAME, value, cookieOptions());
}

function endSession(res) {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie(COOKIE_NAME, opts);
}

function readSession(req) {
  const raw = req.signedCookies?.[COOKIE_NAME];
  if (!raw) return null; // missing, or signature didn't match (cookie-parser returns false)
  try {
    const data = JSON.parse(raw);
    if (!ROLE_RANK[data.role] || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return { role: data.role };
  } catch {
    return null;
  }
}

/** Route guard. Usage: router.get('/x', requireRole('manager'), handler) */
function requireRole(minRole = 'register') {
  return (req, res, next) => {
    const session = readSession(req);
    if (!session) return res.status(401).json({ error: 'Please sign in.' });
    if (ROLE_RANK[session.role] < ROLE_RANK[minRole]) {
      return res.status(403).json({ error: 'A manager code is required for this.' });
    }
    req.session = session;
    next();
  };
}

module.exports = { roleForCode, startSession, endSession, readSession, requireRole };
