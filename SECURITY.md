# Security

This document lists the protections built into the app, what each one stops, and what you still need to do before going live.

## Protections in place

| Risk | Protection | Where |
|---|---|---|
| **Leaked secrets** | Codes, session secret and database password live only in `.env`, which `.gitignore` keeps out of GitHub. In production the app refuses to start if a secret is missing, left at the default, or too short. | `server/config/index.js`, `.gitignore` |
| **Unauthorised use** | Every API route requires sign-in. Two roles: *register* (checkout) and *manager* (reports, staff and catalog changes). | `server/middleware/auth.js`, each route file |
| **Stolen or forged sessions** | Session cookie is HMAC-signed, `httpOnly` (scripts can't read it), `SameSite=Strict`, `Secure` over HTTPS, and its expiry is checked on the server. | `server/middleware/auth.js` |
| **Guessing access codes** | Sign-in is limited to 10 failed attempts per 15 minutes per IP. Codes are compared in constant time. | `server/middleware/security.js`, `auth.js` |
| **Cross-site request forgery (CSRF)** | `SameSite=Strict` cookies, an Origin check on every POST/PATCH/DELETE, and JSON-only request bodies. | `server/middleware/security.js` |
| **Cross-site scripting (XSS)** | All server data is HTML-escaped before display. A strict Content Security Policy allows only this server's own scripts and styles; there are no inline scripts, inline styles or CDN scripts. Product image URLs are checked. | `client/js/utils.js`, `security.js`, `client/html/*` |
| **NoSQL injection** | Mongoose `sanitizeFilter` neutralises `$` operators in queries. Ids, dates and quantities are strictly validated. Search text is regex-escaped and length-limited. | `server/config/db.js`, `server/utils/validate.js`, routes |
| **Tampering with prices or payouts** | The browser never sends prices or rates. The server looks them up and recalculates everything. Sales can't be edited or deleted through the API. | `server/routes/sales.js` |
| **Mass assignment** | Routes copy only whitelisted fields from requests. Schemas enforce types, lengths and formats. | routes, `server/models/*` |
| **Flooding / oversized requests** | API rate limit, 20 KB body limit, caps on items (100), quantity (99) and helpers (20). | `security.js`, `app.js`, `sales.js` |
| **Information leaks** | Errors return short friendly messages, never stack traces. The `X-Powered-By` header is removed. Only `client/` folders and Bootstrap are served; server code, `.env` and `package.json` are not reachable. | `errorHandler.js`, `app.js` |
| **Clickjacking** | `frame-ancestors 'none'` and `X-Frame-Options`: the app can't be embedded in another site. | `security.js` |
| **Open redirects** | After sign-in, the app only redirects to pages on its own site. | `client/js/utils.js` (`safeNext`) |
| **Supply-chain risk** | Bootstrap is installed from npm and served locally (no CDN). `package-lock.json` pins exact versions. CI runs `npm audit`, and Dependabot proposes security updates. | `app.js`, `.github/` |
| **Predictable receipt numbers** | Generated with `crypto.randomBytes`. | `sales.js` |

These protections are checked by the automated tests in `tests/security.test.js` and `tests/ratelimit.test.js`.

## Before you go live (checklist)

- [ ] Copy `.env.example` to `.env` on the server and set `NODE_ENV=production`.
- [ ] Generate a new `SESSION_SECRET`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- [ ] Choose strong, different `REGISTER_CODE` and `MANAGER_CODE` values (12+ characters). Change them when staff leave.
- [ ] Serve the app over **HTTPS only** (most hosts do this automatically). Set `TRUST_PROXY=1` if behind a proxy.
- [ ] Use a MongoDB user with access to this one database only, and restrict network access (Atlas: IP access list).
- [ ] Turn on MongoDB backups.
- [ ] Keep the GitHub repository **private**, and turn on two-factor authentication for your GitHub account.
- [ ] Merge Dependabot security pull requests promptly. Run `npm audit` before each release.

## Known limitations

- Devices share a role code, so the app can't prove *which associate* is at the register. Add per-associate PINs before using reports for payroll disputes.
- There is no audit log of manager changes to staff or the catalog yet.

## Reporting a problem

If you find a security issue, don't open a public GitHub issue. Tell the project owner directly.
