const jwt = require('jsonwebtoken');
const pool = require('../DB/pool');
require('dotenv').config();

async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }
  const token = header.split(' ')[1];
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    const [[account]] = await pool.query('SELECT role, is_suspended FROM Users WHERE id = ?', [req.user.id]);
    if (!account || account.is_suspended) return res.status(403).json({ error: 'This account is unavailable' });
    req.user.role = account.role;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Could not verify account access' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access only' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin };