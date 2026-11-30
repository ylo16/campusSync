const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseDays, parseTime, toHHMM, splitDays } = require('../validators');

const router = express.Router();
router.use(requireAuth);

const serialize = (row) => ({
  id: row.id,
  name: row.name,
  instructor: row.instructor,
  days: splitDays(row.days),
  start_time: toHHMM(row.start_time),
  end_time: toHHMM(row.end_time),
});

// Returns { error } or { values } so create and update share one set of rules.
function parseCourse(body = {}) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return { error: 'Course name is required' };
  const days = parseDays(body.days);
  if (!days) return { error: 'Choose at least one meeting day' };
  const start = parseTime(body.start_time);
  const end = parseTime(body.end_time);
  if (!start || !end) return { error: 'Start and end time are required (HH:MM)' };
  if (end <= start) return { error: 'End time must be after the start time' };
  const instructor = typeof body.instructor === 'string' && body.instructor.trim()
    ? body.instructor.trim() : null;
  return { values: { name, instructor, days, start, end } };
}

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM courses WHERE user_id = ? ORDER BY name',
      [req.user.id],
    );
    res.json(rows.map(serialize));
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { error, values } = parseCourse(req.body);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'INSERT INTO courses (user_id, name, instructor, days, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, values.name, values.instructor, values.days, values.start, values.end],
    );
    const [rows] = await pool.query('SELECT * FROM courses WHERE id = ?', [result.insertId]);
    return res.status(201).json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { error, values } = parseCourse(req.body);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'UPDATE courses SET name = ?, instructor = ?, days = ?, start_time = ?, end_time = ? WHERE id = ? AND user_id = ?',
      [values.name, values.instructor, values.days, values.start, values.end, req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Course not found' });
    const [rows] = await pool.query('SELECT * FROM courses WHERE id = ?', [req.params.id]);
    return res.json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM courses WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Course not found' });
    return res.status(204).end();
  } catch (err) { return next(err); }
});

module.exports = router;
