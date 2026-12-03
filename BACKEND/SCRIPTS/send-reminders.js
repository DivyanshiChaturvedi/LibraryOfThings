require('dotenv').config();
const pool = require('../DB/pool');
const { notifyUser } = require('../UTILS/notifications');

async function run() {
  try {
    const [rows] = await pool.query(`
      SELECT l.id, br.borrower_id, br.item_id, i.name AS item_name, l.due_at,
             CASE WHEN l.due_at < NOW() THEN 'overdue' ELSE 'due_soon' END AS reminder_type
      FROM Loans l
      JOIN Borrow_Requests br ON br.id = l.request_id
      JOIN Items i ON i.id = br.item_id
      WHERE l.returned_at IS NULL
        AND l.due_at < DATE_ADD(NOW(), INTERVAL 24 HOUR)
    `);
    for (const loan of rows) {
      if (loan.reminder_type === 'due_soon' && new Date(loan.due_at) <= new Date()) continue;
      const dueText = new Date(loan.due_at).toLocaleString();
      await notifyUser(loan.borrower_id, {
        type: loan.reminder_type,
        message: loan.reminder_type === 'overdue'
          ? `${loan.item_name} is overdue. Please arrange its return as soon as possible.`
          : `${loan.item_name} is due soon (${dueText}). Please plan its return.`,
        link: '/my-borrowings',
        dedupeKey: `${loan.reminder_type}:${loan.id}:${loan.reminder_type === 'overdue' ? new Date().toISOString().slice(0, 10) : 'once'}`
      }, { waitForEmail: true });
    }
    console.log(`Processed reminders for ${rows.length} active loan(s).`);
  } finally {
    await pool.end();
  }
}

run().catch((error) => {
  console.error('Reminder job failed:', error);
  process.exitCode = 1;
});
