/**
 * Unified session handling: supports both Authorization: Bearer <jwt> and
 * HttpOnly / Secure / SameSite=Lax cookies for browser sessions.
 */
const jwt = require('jsonwebtoken');
const { IS_PROD, isSecureRequest } = require('./security');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-this-secret';
const CUSTOMER_COOKIE = 'nw_customer';
const ADMIN_COOKIE = 'nw_admin';

if (IS_PROD && (JWT_SECRET.length < 32 || JWT_SECRET.startsWith('dev-only') || JWT_SECRET.includes('CHANGE_ME'))) {
  throw new Error('JWT_SECRET must be a strong random value (>= 32 chars) in production.');
}

function signToken(payload, expiresIn) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

function signCustomer(user) {
  return signToken({ id: user.id, email: user.email, role: 'customer' }, '7d');
}

function signAdmin(admin) {
  return signToken({ id: admin.id, email: admin.email, role: 'admin' }, '12h');
}

function cookieOptions(req) {
  return {
    httpOnly: true,
    secure: IS_PROD || isSecureRequest(req),
    sameSite: 'lax',
    path: '/',
  };
}

function setCustomerCookie(req, res, token) {
  res.cookie(CUSTOMER_COOKIE, token, { ...cookieOptions(req), maxAge: 7 * 24 * 60 * 60 * 1000 });
}

function setAdminCookie(req, res, token) {
  res.cookie(ADMIN_COOKIE, token, { ...cookieOptions(req), maxAge: 12 * 60 * 60 * 1000 });
}

function clearSessionCookies(res) {
  res.clearCookie(CUSTOMER_COOKIE, { httpOnly: true, sameSite: 'lax', path: '/' });
  res.clearCookie(ADMIN_COOKIE, { httpOnly: true, sameSite: 'lax', path: '/' });
}

function readToken(req, role) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  const candidates = [bearer, req.cookies && req.cookies[CUSTOMER_COOKIE], req.cookies && req.cookies[ADMIN_COOKIE]];
  for (const token of candidates) {
    if (!token) continue;
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      if (payload.role === role) return payload;
    } catch {
      // Try the next credential source.
    }
  }
  return null;
}

function optionalCustomer(req, _res, next) {
  req.customer = readToken(req, 'customer');
  next();
}

function requireCustomer(req, res, next) {
  const user = readToken(req, 'customer');
  if (!user) return res.status(401).json({ error: 'Please sign in to your account.' });
  req.customer = user;
  next();
}

function requireAdmin(req, res, next) {
  const admin = readToken(req, 'admin');
  if (!admin) return res.status(401).json({ error: 'Login required.' });
  req.admin = admin;
  next();
}

module.exports = {
  JWT_SECRET,
  signToken,
  signCustomer,
  signAdmin,
  setCustomerCookie,
  setAdminCookie,
  clearSessionCookies,
  readToken,
  optionalCustomer,
  requireCustomer,
  requireAdmin,
};
