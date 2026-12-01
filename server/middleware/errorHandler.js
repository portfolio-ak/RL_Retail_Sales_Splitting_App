/**
 * server/middleware/errorHandler.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   Turn any error into a short, safe JSON message.
 *
 * SECURITY NOTE
 *   Stack traces and database error text can reveal internals (file paths,
 *   collection names, versions). Users only ever see a friendly message; full
 *   details are logged on the server.
 *
 * PSEUDOCODE
 *   IF error carries an explicit status (thrown by our own code) → send it
 *   IF Mongoose validation / bad id                               → 400 "invalid data"
 *   IF duplicate key                                              → 409
 *   IF body JSON is malformed or too large                        → 400 / 413
 *   OTHERWISE log it and send 500 "Something went wrong"
 * ----------------------------------------------------------------------------
 */
const config = require('../config');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.status && err.expose !== false && err.status < 500) {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
    return res.status(err.status).json({ error: err.message });
  }
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return res.status(400).json({ error: first?.message || 'Some of the data is invalid.' });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: 'Some of the data is invalid.' });
  if (err.code === 11000) return res.status(409).json({ error: 'That record already exists.' });

  console.error(`[error] ${req.method} ${req.originalUrl}`, config.isProduction ? err.message : err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

/** Helper for routes: throw badRequest('message') to send a 400 with that message. */
const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

module.exports = { errorHandler, badRequest };
