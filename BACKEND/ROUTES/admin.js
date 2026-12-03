const express = require('express');
const pool = require('../DB/pool');
const { requireAuth, requireAdmin } = require('../MIDDLEWARE/auth');
const { notifyUser } = require('../UTILS/notifications');
const router = express.Router();

router.get('/leaderboard', async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT u.id, u.name, u.area, COUNT(l.id) AS loans_given,
             RANK() OVER (ORDER BY COUNT(l.id) DESC) AS lender_rank
      FROM Users u
      JOIN Items i ON i.owner_id = u.id
      JOIN Borrow_Requests br ON br.item_id = i.id
      JOIN Loans l ON l.request_id = br.id
      GROUP BY u.id, u.name, u.area
      ORDER BY lender_rank LIMIT 20
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not build leaderboard' });
  }
});

router.get('/overdue', requireAuth, requireAdmin, async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT of.*, i.name AS item_name, u.name AS borrower_name
    FROM Overdue_Flags of
    JOIN Loans l ON l.id = of.loan_id
    JOIN Borrow_Requests br ON br.id = l.request_id
    JOIN Items i ON i.id = br.item_id
    JOIN Users u ON u.id = br.borrower_id
    ORDER BY of.flagged_on DESC
  `);
  res.json(rows);
});

router.get('/stats', requireAuth, requireAdmin, async (_req, res) => {
  const [[stats]] = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM Users) AS total_users,
      (SELECT COUNT(*) FROM Items) AS total_items,
      (SELECT COUNT(*) FROM Items WHERE status = 'available') AS available_items,
      (SELECT COUNT(*) FROM Loans WHERE returned_at IS NULL) AS active_loans,
      (SELECT COUNT(*) FROM Loans WHERE returned_at IS NULL AND due_at < NOW()) AS overdue_now,
      (SELECT COALESCE(SUM(amount),0) FROM Late_Fees) AS total_late_fees_collected
  `);
  res.json(stats);
});

router.get('/reports', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT r.*, reporter.name AS reporter_name, reported.name AS reported_user_name,
             i.name AS item_name
      FROM Reports r
      JOIN Users reporter ON reporter.id = r.reporter_id
      LEFT JOIN Users reported ON reported.id = r.user_id
      LEFT JOIN Items i ON i.id = r.item_id
      ORDER BY FIELD(r.status, 'open', 'reviewed', 'resolved', 'dismissed'), r.created_at DESC
    `);
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not fetch reports' });
  }
});

router.patch('/reports/:id', requireAuth, requireAdmin, async (req, res) => {
  const { status, admin_note } = req.body;
  if (!['reviewed', 'resolved', 'dismissed'].includes(status) || String(admin_note || '').length > 2000) {
    return res.status(400).json({ error: 'Choose a valid report status and a note of at most 2000 characters' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE Reports SET status = ?, admin_note = ?, reviewed_at = NOW() WHERE id = ?',
      [status, String(admin_note || '').trim() || null, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Report not found' });
    const [[report]] = await pool.query('SELECT reporter_id FROM Reports WHERE id = ?', [req.params.id]);
    await notifyUser(report.reporter_id, {
      type: 'report_update',
      message: `Your report was marked ${status}.`,
      link: '/notifications',
      dedupeKey: `report:${req.params.id}:${status}`
    });
    res.json({ status });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not update report' });
  }
});

router.post('/reports/:id/action', requireAuth, requireAdmin, async (req, res) => {
  const { action } = req.body;
  if (!['unlist_item', 'suspend_user', 'reinstate_user'].includes(action)) {
    return res.status(400).json({ error: 'Choose a supported moderation action' });
  }
  try {
    const [[report]] = await pool.query(
      `SELECT r.item_id, r.user_id, u.role AS reported_role
       FROM Reports r LEFT JOIN Users u ON u.id = r.user_id WHERE r.id = ?`,
      [req.params.id]
    );
    if (!report) return res.status(404).json({ error: 'Report not found' });
    if (action === 'unlist_item') {
      if (!report.item_id) return res.status(409).json({ error: 'This report is not linked to an item' });
      await pool.query("UPDATE Items SET status = 'unlisted' WHERE id = ?", [report.item_id]);
    } else {
      if (!report.user_id) return res.status(409).json({ error: 'This report is not linked to a user' });
      if (action === 'suspend_user' && report.reported_role === 'admin') {
        return res.status(409).json({ error: 'Admin accounts cannot be suspended through a member report' });
      }
      await pool.query('UPDATE Users SET is_suspended = ? WHERE id = ?', [action === 'suspend_user' ? 1 : 0, report.user_id]);
    }
    await pool.query("UPDATE Reports SET status = 'reviewed', reviewed_at = NOW() WHERE id = ?", [req.params.id]);
    res.json({ action, status: 'reviewed' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not apply moderation action' });
  }
});

module.exports = router;