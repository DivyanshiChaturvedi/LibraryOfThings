const express = require('express');
const pool = require('../DB/pool');
const { requireAuth } = require('../MIDDLEWARE/auth');
const { notifyUser } = require('../UTILS/notifications');
const router = express.Router();

router.post('/', requireAuth, async (req, res) => {
  const { item_id, from_date, to_date } = req.body;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const validDate = (date) => {
    if (!datePattern.test(String(date || ''))) return false;
    const parsed = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  };
  if (!Number.isInteger(Number(item_id)) || Number(item_id) < 1 ||
      !validDate(from_date) || !validDate(to_date) || from_date > to_date ||
      from_date < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: 'Choose a valid item and future date range with the end on or after the start' });
  }
  try {
    const [[item]] = await pool.query('SELECT owner_id, status, name FROM Items WHERE id = ?', [item_id]);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    if (item.owner_id === req.user.id) {
      return res.status(409).json({ error: 'You cannot request to borrow your own item' });
    }
    if (item.status === 'unlisted') {
      return res.status(409).json({ error: 'This item is no longer listed' });
    }

    const [result] = await pool.query(
      'INSERT INTO Borrow_Requests (item_id, borrower_id, from_date, to_date) VALUES (?, ?, ?, ?)',
      [item_id, req.user.id, from_date, to_date]
    );
    await pool.query("UPDATE Items SET status = 'requested' WHERE id = ? AND status = 'available'", [item_id]);
    await notifyUser(item.owner_id, {
      type: 'request',
      message: `A member requested ${item.name} from ${from_date} to ${to_date}.`,
      link: '/owner-requests',
      dedupeKey: `request:${result.insertId}`
    });
    res.status(201).json({ id: result.insertId, status: 'pending' });
  } catch (err) {
    if (err.sqlState === '45000') return res.status(409).json({ error: err.sqlMessage });
    console.error(err);
    res.status(500).json({ error: 'Could not create request' });
  }
});

router.post('/:id/approve', requireAuth, async (req, res) => {
  const requestId = req.params.id;
  const conn = await pool.getConnection();
  try {
    const [[check]] = await conn.query(
      `SELECT i.owner_id, i.status AS item_status, br.borrower_id
       FROM Borrow_Requests br JOIN Items i ON i.id = br.item_id WHERE br.id = ?`,
      [requestId]
    );
    if (!check) return res.status(404).json({ error: 'Request not found' });
    if (check.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your item' });
    if (check.item_status === 'unlisted') return res.status(409).json({ error: 'This item has been unlisted' });
    if (check.borrower_id === check.owner_id) {
      return res.status(409).json({ error: 'You cannot approve a request to borrow your own item' });
    }

    await conn.query('SET @loan_id = 0');
    await conn.query('CALL issue_loan(?, @loan_id)', [requestId]);
    const [[{ '@loan_id': loanId }]] = await conn.query('SELECT @loan_id AS `@loan_id`');
    await notifyUser(check.borrower_id, {
      type: 'approved',
      message: 'Your borrowing request was approved.',
      link: '/my-borrowings',
      dedupeKey: `approved:${requestId}`
    });

    res.json({ loan_id: loanId, status: 'approved' });
  } catch (err) {
    if (err.sqlState === '45000') return res.status(409).json({ error: err.sqlMessage });
    console.error(err);
    res.status(500).json({ error: 'Could not approve request' });
  } finally {
    conn.release();
  }
});

router.post('/:id/reject', requireAuth, async (req, res) => {
  const requestId = req.params.id;
  try {
    const [[check]] = await pool.query(
      `SELECT i.id AS item_id, i.owner_id, br.borrower_id, i.name
       FROM Borrow_Requests br JOIN Items i ON i.id = br.item_id WHERE br.id = ? AND br.status = 'pending'`,
      [requestId]
    );
    if (!check) return res.status(404).json({ error: 'Request not found' });
    if (check.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your item' });

    await pool.query("UPDATE Borrow_Requests SET status = 'rejected' WHERE id = ? AND status = 'pending'", [requestId]);
    await pool.query("UPDATE Items SET status = 'available' WHERE id = ? AND status <> 'unlisted'", [check.item_id]);
    await notifyUser(check.borrower_id, {
      type: 'rejected',
      message: `Your request to borrow ${check.name} was declined.`,
      link: '/my-borrowings',
      dedupeKey: `rejected:${requestId}`
    });
    res.json({ status: 'rejected' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not reject request' });
  }
});

router.get('/incoming', requireAuth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT br.*, i.name AS item_name, u.name AS borrower_name
     FROM Borrow_Requests br JOIN Items i ON i.id = br.item_id JOIN Users u ON u.id = br.borrower_id
     WHERE i.owner_id = ? ORDER BY br.created_at DESC`,
    [req.user.id]
  );
  res.json(rows);
});

router.get('/mine', requireAuth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT br.*, i.name AS item_name, i.deposit, u.name AS owner_name,
            l.id AS loan_id, l.issued_at, l.due_at, l.returned_at
     FROM Borrow_Requests br
     JOIN Items i ON i.id = br.item_id
     JOIN Users u ON u.id = i.owner_id
     LEFT JOIN Loans l ON l.request_id = br.id
     WHERE br.borrower_id = ?
     ORDER BY br.created_at DESC`,
    [req.user.id]
  );
  res.json(rows);
});

module.exports = router;