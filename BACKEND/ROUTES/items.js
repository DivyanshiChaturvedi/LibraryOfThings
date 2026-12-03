const express = require('express');
const pool = require('../DB/pool');
const { requireAuth } = require('../MIDDLEWARE/auth');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const router = express.Router();
const uploadDirectory = path.join(__dirname, '..', 'uploads');
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 5 * 1024 * 1024 }
});

fs.mkdirSync(uploadDirectory, { recursive: true });

function receiveItemPhoto(req, res, next) {
  photoUpload.single('photo')(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Photo must be 5 MB or smaller' });
    }
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Upload one photo at a time' });
    }
    next(error);
  });
}

function getPhotoExtension(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

router.get('/', async (req, res) => {
  const { category, area, search, sort = 'availability', from_date: fromDate, to_date: toDate } = req.query;
  let sql = `SELECT i.*, c.name AS category, u.area, u.name AS owner_name,
                    COUNT(DISTINCT l.id) AS popularity,
                    COALESCE(AVG(rv.rating), 0) AS average_rating,
                    COUNT(DISTINCT rv.id) AS review_count,
                    CASE WHEN EXISTS (
                      SELECT 1 FROM Borrow_Requests br
                      WHERE br.item_id = i.id AND br.status IN ('pending', 'approved')
                        AND br.from_date <= COALESCE(?, CURRENT_DATE)
                        AND br.to_date >= COALESCE(?, CURRENT_DATE)
                    ) THEN 0 ELSE 1 END AS date_available
             FROM Items i
             JOIN Categories c ON c.id = i.category_id
             JOIN Users u ON u.id = i.owner_id
             LEFT JOIN Borrow_Requests lbr ON lbr.item_id = i.id AND lbr.status = 'approved'
             LEFT JOIN Loans l ON l.request_id = lbr.id AND l.returned_at IS NOT NULL
             LEFT JOIN Reviews rv ON rv.loan_id = l.id
             WHERE i.status <> 'unlisted'`;
  const params = [toDate || null, fromDate || null];
  if (category) { sql += ' AND c.name = ?'; params.push(category); }
  if (area)     { sql += ' AND u.area = ?'; params.push(area); }
  const searchTerms = String(search || '').trim().split(/\s+/).filter(Boolean);
  for (const term of searchTerms) {
    sql += " AND (i.name LIKE ? OR COALESCE(i.description, '') LIKE ? OR c.name LIKE ? OR u.area LIKE ?)";
    const partialTerm = `%${term}%`;
    params.push(partialTerm, partialTerm, partialTerm, partialTerm);
  }
  sql += ' GROUP BY i.id';
  if (sort === 'popular') sql += ' ORDER BY popularity DESC, date_available DESC, i.created_at DESC';
  else if (sort === 'rating') sql += ' ORDER BY average_rating DESC, review_count DESC, date_available DESC';
  else sql += ' ORDER BY date_available DESC, i.created_at DESC';
  try {
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not fetch items' });
  }
});

router.get('/categories', async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM Categories ORDER BY name');
  res.json(rows);
});

router.get('/:id/availability', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT br.id, br.from_date, br.to_date, br.status
       FROM Borrow_Requests br
       WHERE br.item_id = ? AND br.status IN ('pending', 'approved')
       ORDER BY br.from_date`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not fetch item availability' });
  }
});

router.get('/:id/reviews', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT rv.id, rv.rating, rv.comment, rv.created_at, u.name AS borrower_name
       FROM Reviews rv JOIN Loans l ON l.id = rv.loan_id
       JOIN Borrow_Requests br ON br.id = l.request_id
       JOIN Users u ON u.id = br.borrower_id
       WHERE br.item_id = ? AND l.returned_at IS NOT NULL
       ORDER BY rv.created_at DESC LIMIT 50`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not fetch item reviews' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT i.*, c.name AS category, u.name AS owner_name, u.area,
              (SELECT AVG(rv.rating) FROM Reviews rv JOIN Loans l ON l.id = rv.loan_id
               JOIN Borrow_Requests br ON br.id = l.request_id
               WHERE br.item_id = i.id AND l.returned_at IS NOT NULL) AS average_rating,
              (SELECT COUNT(*) FROM Reviews rv JOIN Loans l ON l.id = rv.loan_id
               JOIN Borrow_Requests br ON br.id = l.request_id
               WHERE br.item_id = i.id AND l.returned_at IS NOT NULL) AS review_count
       FROM Items i JOIN Categories c ON c.id = i.category_id JOIN Users u ON u.id = i.owner_id
       WHERE i.id = ?`, [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Item not found' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not fetch item' });
  }
});

router.post('/', requireAuth, receiveItemPhoto, async (req, res) => {
  const { category_id, name, description, deposit, condition, pickup_details } = req.body;
  if (!category_id || !String(name || '').trim() || deposit == null || !Number.isFinite(Number(deposit)) || Number(deposit) < 0) {
    return res.status(400).json({ error: 'category_id, name and a non-negative deposit are required' });
  }
  let storedPhotoPath;
  try {
    let imageUrl = null;
    if (req.file) {
      const extension = getPhotoExtension(req.file.buffer);
      if (!extension) return res.status(400).json({ error: 'Choose a valid JPEG, PNG, or WebP image' });
      const filename = `${crypto.randomUUID()}${extension}`;
      storedPhotoPath = path.join(uploadDirectory, filename);
      await fs.promises.writeFile(storedPhotoPath, req.file.buffer);
      imageUrl = `/uploads/${filename}`;
    }
    const [result] = await pool.query(
      `INSERT INTO Items (owner_id, category_id, name, description, deposit, image_url, item_condition, pickup_details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, category_id, String(name).trim(), description || null, deposit, imageUrl,
        String(condition || '').trim() || null, String(pickup_details || '').trim() || null]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    if (storedPhotoPath) await fs.promises.unlink(storedPhotoPath).catch(() => {});
    console.error(err);
    res.status(500).json({ error: 'Could not create item' });
  }
});

router.get('/mine/list', requireAuth, async (req, res) => {
  const [items] = await pool.query('SELECT * FROM Items WHERE owner_id = ?', [req.user.id]);
  res.json(items);
});

module.exports = router;