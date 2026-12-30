/**
 * Production security essentials: env validation, security headers,
 * HTTPS enforcement, rate limiting and structured access/error logging.
 */
const fs = require('fs');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const IS_PROD = process.env.NODE_ENV === 'production';
const FORCE_HTTPS = process.env.FORCE_HTTPS === '1' || IS_PROD;
const LOG_DIR = path.join(__dirname, '..', 'logs');

function validateEnv() {
  const problems = [];
  const secret = process.env.JWT_SECRET || '';
  if (IS_PROD) {
    if (secret.length < 32 || secret.startsWith('dev-only') || secret.includes('CHANGE_ME')) {
      problems.push('JWT_SECRET must be a random string of at least 32 characters in production.');
    }
    if (!process.env.DB_PASSWORD || process.env.DB_PASSWORD.includes('CHANGE_ME')) {
      problems.push('DB_PASSWORD must be set to a strong password in production.');
    }
    if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.includes('CHANGE_ME')) {
      problems.push('ADMIN_PASSWORD must be set to a strong password in production.');
    }
    if (!process.env.APP_URL || !/^https:\/\//.test(process.env.APP_URL)) {
      problems.push('APP_URL must be set to the public https:// origin (e.g. https://shop.example.com).');
    }
  }
  if (problems.length) {
    throw new Error('Production configuration check failed:\n  - ' + problems.join('\n  - '));
  }
}

function securityHeaders() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: FORCE_HTTPS ? [] : null,
      },
    },
    hsts: FORCE_HTTPS
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false,
  });
}

function isSecureRequest(req) {
  return req.secure || (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

function forceHttps(req, res, next) {
  if (!FORCE_HTTPS || isSecureRequest(req)) return next();
  // Health probes behind a TLS-terminating proxy may arrive over plain HTTP internally.
  if (req.path === '/api/health' && req.headers['x-forwarded-proto']) return next();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0];
  return res.redirect(308, `https://${host}${req.originalUrl}`);
}

// Enforce limits in production (or when explicitly enabled for testing);
// local development is unthrottled so repeated test runs are not blocked.
const ENFORCE_LIMITS = IS_PROD || process.env.RATE_LIMIT_ENFORCE === '1';

function limiter({ windowMs, max, label }) {
  return rateLimit({
    windowMs,
    max,
    skip: () => !ENFORCE_LIMITS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: `Too many ${label} requests. Please try again later.` },
    handler: (req, res, next, options) => {
      logEvent('rate-limit', `${label} from ${req.ip}`);
      res.status(options.statusCode).json(options.message);
    },
  });
}

const envMax = (key, fallback) => Math.max(1, Number(process.env[key]) || fallback);
const apiLimiter = limiter({ windowMs: 15 * 60 * 1000, max: envMax('RATE_LIMIT_API', 600), label: 'API' });
const authLimiter = limiter({ windowMs: 15 * 60 * 1000, max: envMax('RATE_LIMIT_AUTH', 60), label: 'authentication' });
const orderLimiter = limiter({ windowMs: 15 * 60 * 1000, max: envMax('RATE_LIMIT_ORDER', 120), label: 'checkout' });
const adminLoginLimiter = limiter({ windowMs: 15 * 60 * 1000, max: envMax('RATE_LIMIT_ADMIN', 30), label: 'admin login' });

function logEvent(level, message) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    const line = `${new Date().toISOString()} [${level}] ${message}\n`;
    fs.appendFileSync(path.join(LOG_DIR, `${level}-${day}.log`), line, 'utf8');
  } catch {
    // Logging must never break a request.
  }
}

function accessLogger() {
  return (req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - started;
      logEvent('access', `${req.ip} ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
    });
    next();
  };
}

module.exports = {
  IS_PROD,
  FORCE_HTTPS,
  validateEnv,
  securityHeaders,
  isSecureRequest,
  forceHttps,
  apiLimiter,
  authLimiter,
  orderLimiter,
  adminLoginLimiter,
  accessLogger,
  logEvent,
};
