/**
 * server/config/index.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   Single place that reads environment variables (from .env or the host),
 *   checks they are sensible, and exports a frozen config object.
 *
 * WHY
 *   Secrets (access codes, session secret, database URL) must never be written
 *   in source code, because the code is going to GitHub. They live in .env,
 *   which .gitignore keeps out of the repository.
 *
 * PSEUDOCODE
 *   load .env into process.env
 *   read each setting, falling back to a safe development default
 *   IF running in production:
 *       refuse to start when any secret is missing, still a default, or too short
 *   ELSE (development):
 *       print a warning when development defaults are in use
 *   export the settings (read-only)
 * ----------------------------------------------------------------------------
 */
require('dotenv').config();

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';

// Development-only fallbacks. In production the app refuses to start with these.
const DEV_DEFAULTS = {
  SESSION_SECRET: 'dev-only-session-secret-change-me-0000000000',
  REGISTER_CODE: 'register-dev-code',
  MANAGER_CODE: 'manager-dev-code',
};

const config = {
  env,
  isProduction,
  port: Number(process.env.PORT) || 3000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/raltherin_commission',

  // Sales tax as a fraction, e.g. 0.0825 = 8.25%.
  taxRate: Number(process.env.TAX_RATE ?? 0.0825),

  // Signs the sign-in cookie so it cannot be forged or edited in the browser.
  sessionSecret: process.env.SESSION_SECRET || DEV_DEFAULTS.SESSION_SECRET,
  sessionHours: Number(process.env.SESSION_HOURS) || 12,

  // Two access levels:
  //   register → can ring up sales (sales floor devices)
  //   manager  → everything a register can do, plus reports and catalog/staff changes
  registerCode: process.env.REGISTER_CODE || DEV_DEFAULTS.REGISTER_CODE,
  managerCode: process.env.MANAGER_CODE || DEV_DEFAULTS.MANAGER_CODE,

  // Set to 1 when running behind a reverse proxy / load balancer (Render, Heroku,
  // Nginx, etc.) so rate limiting and secure cookies see the real client.
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
};

// ---- Validation ---------------------------------------------------------------
const problems = [];
if (!(config.taxRate >= 0 && config.taxRate < 1)) problems.push('TAX_RATE must be a fraction between 0 and 1 (e.g. 0.0825).');
if (config.registerCode === config.managerCode) problems.push('REGISTER_CODE and MANAGER_CODE must be different.');

if (isProduction) {
  for (const key of Object.keys(DEV_DEFAULTS)) {
    const value = process.env[key];
    if (!value || value === DEV_DEFAULTS[key]) problems.push(`${key} must be set in production.`);
  }
  if (config.sessionSecret.length < 32) problems.push('SESSION_SECRET must be at least 32 characters.');
  if (config.registerCode.length < 8 || config.managerCode.length < 8) problems.push('Access codes must be at least 8 characters.');
} else if (config.sessionSecret === DEV_DEFAULTS.SESSION_SECRET) {
  console.warn('[config] Using development defaults. Copy .env.example to .env and set your own codes.');
}

if (problems.length) {
  console.error('[config] Cannot start:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}

module.exports = Object.freeze(config);
