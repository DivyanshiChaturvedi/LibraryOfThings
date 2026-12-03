const express = require('express');
const pool = require('../DB/pool');
const { requireAuth } = require('../MIDDLEWARE/auth');
const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, type, message, link, read_at, created_at FROM Notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100',
      [req.user.id]
    );
    const emailConfigured = Boolean(
      process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER &&
      process.env.SMTP_PASSWORD && process.env.SMTP_FROM
    );
    res.json({ notifications: rows, email_configured: emailConfigured });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not fetch notifications' });
  }
});

router.get('/unread-count', requireAuth, async (req, res) => {
  try {
    const [[row]] = await pool.query(
      'SELECT COUNT(*) AS count FROM Notifications WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    );
    res.json({ count: row.count });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not fetch unread count' });
  }
});

router.post('/:id/read', requireAuth, async (req, res) => {
  try {
    const [result] = await pool.query(
      'UPDATE Notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Notification not found' });
    res.json({ status: 'read' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not update notification' });
  }
});

module.exports = router;
