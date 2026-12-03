const pool = require('../DB/pool');
const nodemailer = require('nodemailer');

function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD }
  });
}

async function deliverEmail(userId, notificationId, message, link) {
  const [users] = await pool.query('SELECT email, name FROM Users WHERE id = ?', [userId]);
  const transport = getTransport();
  if (!users.length || !transport || !process.env.SMTP_FROM) return;
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: users[0].email,
    subject: 'Library of Things update',
    text: `Hello ${users[0].name},\n\n${message}${link ? `\n\nOpen: ${process.env.APP_URL || ''}${link}` : ''}`
  });
  await pool.query('UPDATE Notifications SET email_sent = 1 WHERE id = ?', [notificationId]);
}

async function notifyUser(userId, { type, message, link = null, dedupeKey = null }, { waitForEmail = false } = {}) {
  try {
    const [result] = await pool.query(
      `INSERT IGNORE INTO Notifications (user_id, type, message, link, dedupe_key)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, type, message, link, dedupeKey]
    );
    if (!result.affectedRows) return;
    const emailDelivery = deliverEmail(userId, result.insertId, message, link)
      .catch((error) => console.error('Notification email could not be sent:', error.message));
    if (waitForEmail) await emailDelivery;
  } catch (error) {
    // Notification delivery is best-effort and must not break borrowing operations.
    console.error('Could not create in-app notification:', error.message);
  }
}

module.exports = { notifyUser };
