/**
 * server/middleware/security.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   HTTP-level protections applied to every request.
 *
 * WHAT EACH PIECE DOES
 *   helmet()          Sets security headers. The most important is the Content
 *                     Security Policy (CSP): the browser may only run scripts and
 *                     styles that come from this server. Injected <script> tags or
 *                     inline event handlers are blocked even if one slips through.
 *   apiLimiter        Caps each IP at a reasonable number of API calls (stops floods
 *                     and scraping).
 *   loginLimiter      Much tighter cap on sign-in attempts (stops code guessing).
 *   requireSameOrigin Rejects state-changing requests (POST/PATCH/DELETE) that come
 *                     from another website. Together with SameSite=Strict cookies
 *                     this blocks cross-site request forgery (CSRF).
 *   requireJson       Mutating API calls must send JSON. HTML forms on other sites
 *                     cannot send JSON, which is a second CSRF barrier.
 * ----------------------------------------------------------------------------
 */
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"], // no inline scripts, no CDNs
      styleSrc: ["'self'"], // no inline styles
      fontSrc: ["'self'"],
      // 'self' for bundled images; https: so real product-photo URLs can be used.
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"], // cannot be embedded in another site (clickjacking)
      formAction: ["'self'"],
      baseUri: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'same-origin' },
});

const json429 = (message) => (req, res) => res.status(429).json({ error: message });

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: json429('Too many requests. Please wait a moment and try again.'),
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true, // only failed attempts count
  handler: json429('Too many sign-in attempts. Try again in 15 minutes.'),
});

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/*
 * PSEUDOCODE
 *   IF method is read-only → allow
 *   origin = Origin header (or Referer as a fallback)
 *   IF origin is missing → allow (same-origin fetches from older browsers / tests)
 *   IF origin's host ≠ this server's host → 403
 */
function requireSameOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const source = req.get('origin') || req.get('referer');
  if (!source) return next();
  try {
    if (new URL(source).host === req.get('host')) return next();
  } catch { /* malformed header → reject below */ }
  return res.status(403).json({ error: 'Cross-site request blocked.' });
}

function requireJson(req, res, next) {
  if (SAFE_METHODS.has(req.method) || req.is('application/json')) return next();
  return res.status(415).json({ error: 'Requests must be sent as JSON.' });
}

module.exports = { securityHeaders, apiLimiter, loginLimiter, requireSameOrigin, requireJson };
