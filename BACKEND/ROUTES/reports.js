const express = require('express');
const pool = require('../DB/pool');
const { requireAuth } = require('../MIDDLEWARE/auth');
const router = express.Router();
const reportTypes = new Set(['item', 'user', 'problem']);

router.post('/', requireAuth, async (req, res) => {
  const { type, item_id, user_id, loan_id, reason } = req.body;
  const cleanReason = String(reason || '').trim();
  if (!reportTypes.has(type) || cleanReason.length < 5 || cleanReason.length > 2000) {
    return res.status(400).json({ error: 'Choose a report type and provide a 5-2000 character reason' });
  }
  if ((type === 'item' || type === 'problem') && !item_id) return res.status(400).json({ error: 'item_id is required' });
  if (type === 'user' && !user_id) return res.status(400).json({ error: 'user_id is required' });
  try {
    if (item_id) {
      const [[item]] = await pool.query('SELECT id FROM Items WHERE id = ?', [item_id]);
      if (!item) return res.status(404).json({ error: 'Item not found' });
    }
    if (user_id) {
      if (Number(user_id) === Number(req.user.id)) return res.status(400).json({ error: 'You cannot report yourself' });
      const [[user]] = await pool.query('SELECT id FROM Users WHERE id = ?', [user_id]);
      if (!user) return res.status(404).json({ error: 'User not found' });
    }
    if (loan_id) {
      const [[loan]] = await pool.query(
        `SELECT l.id FROM Loans l JOIN Borrow_Requests br ON br.id = l.request_id
         WHERE l.id = ? AND (br.borrower_id = ? OR EXISTS
           (SELECT 1 FROM Items i WHERE i.id = br.item_id AND i.owner_id = ?))`,
        [loan_id, req.user.id, req.user.id]
      );
      if (!loan) return res.status(404).json({ error: 'Loan not found or not associated with you' });
    }
    const [result] = await pool.query(
      'INSERT INTO Reports (reporter_id, type, item_id, user_id, loan_id, reason) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, type, item_id || null, user_id || null, loan_id || null, cleanReason]
    );
    res.status(201).json({ id: result.insertId, status: 'open' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not submit report' });
  }
});

module.exports = router;
