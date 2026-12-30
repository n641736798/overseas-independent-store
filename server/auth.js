const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-this-secret';

function signCustomer(user) {
  return jwt.sign({ id: user.id, email: user.email, role: 'customer' }, JWT_SECRET, { expiresIn: '7d' });
}

function readCustomerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    return payload.role === 'customer' ? payload : null;
  } catch {
    return null;
  }
}

function requireCustomer(req, res, next) {
  const user = readCustomerToken(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to your account.' });
  req.customer = user;
  next();
}

function optionalCustomer(req, _res, next) {
  req.customer = readCustomerToken(req);
  next();
}

module.exports = { JWT_SECRET, signCustomer, readCustomerToken, requireCustomer, optionalCustomer };
