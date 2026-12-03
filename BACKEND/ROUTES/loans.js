const express = require('express');
const pool = require('../DB/pool');
const { requireAuth } = require('../MIDDLEWARE/auth');
const { notifyUser } = require('../UTILS/notifications');
const router = express.Router();

router.get('/mine', requireAuth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT l.*, br.item_id, i.name AS item_name, i.owner_id, d.amount AS deposit_amount, d.status AS deposit_status,
            lf.days AS late_days, lf.amount AS late_fee, d.refund_amount,
            rv.rating AS review_rating, rv.comment AS review_comment
     FROM Loans l
     JOIN Borrow_Requests br ON br.id = l.request_id
     JOIN Items i ON i.id = br.item_id
     LEFT JOIN Deposits d ON d.loan_id = l.id
     LEFT JOIN Late_Fees lf ON lf.loan_id = l.id
     LEFT JOIN Reviews rv ON rv.loan_id = l.id
     WHERE br.borrower_id = ? ORDER BY l.issued_at DESC`,
    [req.user.id]
  );
  res.json(rows);
});

router.post('/:id/return', requireAuth, async (req, res) => {
  const loanId = req.params.id;
  try {
    const [[check]] = await pool.query(
      `SELECT br.borrower_id, i.owner_id, i.name, l.returned_at FROM Loans l
       JOIN Borrow_Requests br ON br.id = l.request_id JOIN Items i ON i.id = br.item_id WHERE l.id = ?`,
      [loanId]
    );
    if (!check) return res.status(404).json({ error: 'Loan not found' });
    if (check.borrower_id !== req.user.id) return res.status(403).json({ error: 'Not your loan' });

    await pool.query('CALL return_item(?)', [loanId]);
    if (!check.returned_at) {
      await notifyUser(check.owner_id, {
        type: 'returned',
        message: `${check.name} has been marked as returned.`,
        link: '/owner-requests',
        dedupeKey: `returned:${loanId}`
      });
    }
    const [[lateFee]] = await pool.query('SELECT * FROM Late_Fees WHERE loan_id = ?', [loanId]);
    const [[deposit]] = await pool.query('SELECT refund_amount FROM Deposits WHERE loan_id = ?', [loanId]);
    res.json({ status: 'returned', late_fee: lateFee || null, refund_amount: deposit?.refund_amount ?? 0 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not process return' });
  }
});

router.post('/:id/review', requireAuth, async (req, res) => {
  const { rating, comment } = req.body;
  if (!Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5 ||
      String(comment || '').length > 2000) return res.status(400).json({ error: 'rating must be 1-5 and comment at most 2000 characters' });
  try {
    const [[loan]] = await pool.query(
      `SELECT l.returned_at, br.borrower_id FROM Loans l
       JOIN Borrow_Requests br ON br.id = l.request_id WHERE l.id = ?`,
      [req.params.id]
    );
    if (!loan) return res.status(404).json({ error: 'Loan not found' });
    if (loan.borrower_id !== req.user.id) return res.status(403).json({ error: 'Only the borrower can review this loan' });
    if (!loan.returned_at) return res.status(409).json({ error: 'Reviews are available after the loan is returned' });
    await pool.query('INSERT INTO Reviews (loan_id, rating, comment) VALUES (?, ?, ?)', [req.params.id, Number(rating), String(comment || '').trim() || null]);
    res.status(201).json({ status: 'reviewed' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'This loan already has a review' });
    console.error(err);
    res.status(500).json({ error: 'Could not save review' });
  }
});

module.exports = router;