const jwt = require('jsonwebtoken');

const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.fail('Authorization token missing or malformed', 401);
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'claimpay_secret');
    req.user = decoded;
    next();
  } catch (err) {
    return res.fail('Invalid or expired token', 401);
  }
};

const optionalAuthenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'claimpay_secret');
  } catch (err) {
    req.user = undefined;
  }
  next();
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.fail('Access denied: insufficient permissions', 403);
    }
    next();
  };
};

module.exports = { authenticate, optionalAuthenticate, authorize };
