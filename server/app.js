/**
 * server/app.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   Builds the Express application: security layers, static files, API routes
 *   and error handling. Kept separate from server.js so tests can load the app
 *   without starting a real server or database.
 *
 * REQUEST FLOW (top to bottom, like a pipeline)
 *   1. security headers (CSP etc.)
 *   2. static files       /          → client/html   (pages)
 *                         /css       → client/css
 *                         /js        → client/js  (+ /js/commission.js from shared/)
 *                         /images    → client/images
 *                         /vendor    → Bootstrap served from node_modules (no CDN)
 *   3. /api/*             rate limit → same-origin check → JSON-only → body parser
 *                         → cookies → route (each route checks the user's role)
 *   4. unknown /api path  → 404 JSON
 *   5. any error          → safe JSON message (errorHandler)
 * ----------------------------------------------------------------------------
 */
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

const config = require('./config');
const { securityHeaders, apiLimiter, requireSameOrigin, requireJson } = require('./middleware/security');
const { errorHandler } = require('./middleware/errorHandler');

const ROOT = path.join(__dirname, '..');
const CLIENT = path.join(ROOT, 'client');

const app = express();
app.disable('x-powered-by'); // don't advertise the framework
app.set('trust proxy', config.trustProxy);

// ---- 1. Security headers ---------------------------------------------------------
app.use(securityHeaders);

// ---- 2. Static files ---------------------------------------------------------------
const staticOpts = { dotfiles: 'ignore', index: false, fallthrough: true };
const vendorOpts = { ...staticOpts, maxAge: '7d', immutable: true };

app.use('/css', express.static(path.join(CLIENT, 'css'), staticOpts));
app.use('/js', express.static(path.join(CLIENT, 'js'), staticOpts));
app.use('/images', express.static(path.join(CLIENT, 'images'), staticOpts));
app.get('/js/commission.js', (req, res) => res.sendFile(path.join(ROOT, 'shared', 'commission.js')));
app.use('/vendor/bootstrap', express.static(path.join(ROOT, 'node_modules', 'bootstrap', 'dist'), vendorOpts));
app.use('/vendor/bootstrap-icons', express.static(path.join(ROOT, 'node_modules', 'bootstrap-icons', 'font'), vendorOpts));

// Pages: "/" → index.html, "/reports" or "/reports.html" → reports.html, etc.
app.use(express.static(path.join(CLIENT, 'html'), { ...staticOpts, index: 'index.html', extensions: ['html'] }));

// ---- 3. API ------------------------------------------------------------------------
const api = express.Router();
api.use(apiLimiter, requireSameOrigin, requireJson);
api.use(express.json({ limit: '20kb', strict: true }));
api.use(cookieParser(config.sessionSecret));

api.use('/auth', require('./routes/auth'));
api.use('/settings', require('./routes/settings'));
api.use('/associates', require('./routes/associates'));
api.use('/products', require('./routes/products'));
api.use('/sales', require('./routes/sales'));
api.use('/reports', require('./routes/reports'));

// ---- 4. Unknown API path ---------------------------------------------------------
api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
app.use('/api', api);

// ---- 5. Errors ---------------------------------------------------------------------
app.use(errorHandler);

module.exports = app;
