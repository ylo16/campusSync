const jwt = require('jsonwebtoken');

const isProduction = process.env.NODE_ENV === 'production';
const secret = process.env.JWT_SECRET || (isProduction ? null : 'dev-only-secret');

if (!secret) {
  console.error('JWT_SECRET must be set in production');
  process.exit(1);
}

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, secret, { expiresIn: '7d' });
}

// Rejects requests without a valid Bearer token so logged-out users reach nothing.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Please log in to continue' });
  }
  try {
    const payload = jwt.verify(token, secret);
    req.user = { id: payload.sub, email: payload.email };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Your session expired, please log in again' });
  }
}

module.exports = { signToken, requireAuth };
