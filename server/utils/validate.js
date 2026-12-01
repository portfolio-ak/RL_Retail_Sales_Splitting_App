/**
 * server/utils/validate.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   Small input-checking helpers shared by the routes.
 *
 * RULE OF THUMB
 *   Never trust anything that arrives from the browser. Check type, length and
 *   format before it touches the database.
 * ----------------------------------------------------------------------------
 */
const { Types } = require('mongoose');

/** True only for a real 24-character MongoDB id string. */
const isObjectId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) && Types.ObjectId.isValid(v);

/** Escape text so it can be used literally inside a regular expression (prevents ReDoS / regex injection). */
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Trimmed string or undefined; rejects non-strings and over-long values. */
function cleanString(value, { max = 200 } = {}) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return undefined;
  const t = value.trim();
  return t.length ? t.slice(0, max) : undefined;
}

/** Only allow site-relative paths ("/images/...") or https URLs for product images. */
function isSafeImageUrl(url) {
  if (url === undefined || url === '') return true;
  if (typeof url !== 'string' || url.length > 500) return false;
  if (/^\/[A-Za-z0-9/_.-]+$/.test(url) && !url.includes('..')) return true;
  try { return new URL(url).protocol === 'https:'; } catch { return false; }
}

module.exports = { isObjectId, escapeRegex, cleanString, isSafeImageUrl };
