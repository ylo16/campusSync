const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseDays, parseTime, toHHMM, splitDays } = require('../validators');

const router = express.Router();
router.use(requireAuth);

const TYPES = ['practice', 'game', 'work', 'club'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const serialize = (row) => ({
  id: row.id,
  title: row.title,
  type: row.type,
  repeat: row.weekly_days ? 'weekly' : 'once',
  event_date: row.event_date,
  days: splitDays(row.weekly_days),
  start_time: toHHMM(row.start_time),
  end_time: toHHMM(row.end_time),
});

// An event is either weekly (days) or one-off (date), never both.
function parseEvent(body = {}) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) return { error: 'Event title is required' };
  if (!TYPES.includes(body.type)) return { error: 'Choose practice, game, work, or club' };
  const start = parseTime(body.start_time);
  const end = parseTime(body.end_time);
  if (!start || !end) return { error: 'Start and end time are required (HH:MM)' };
  if (end <= start) return { error: 'End time must be after the start time' };

  let weeklyDays = null;
  let eventDate = null;
  if (body.repeat === 'weekly') {
    weeklyDays = parseDays(body.days);
    if (!weeklyDays) return { error: 'Choose at least one day for a weekly event' };
  } else {
    if (typeof body.event_date !== 'string' || !DATE_PATTERN.test(body.event_date)) {
      return { error: 'Pick a date for a one-time event' };
    }
    eventDate = body.event_date;
  }
  return { values: { title, type: body.type, weeklyDays, eventDate, start, end } };
}

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM events WHERE user_id = ? ORDER BY start_time, title',
      [req.user.id],
    );
    res.json(rows.map(serialize));
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { error, values } = parseEvent(req.body);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'INSERT INTO events (user_id, title, type, event_date, weekly_days, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, values.title, values.type, values.eventDate, values.weeklyDays, values.start, values.end],
    );
    const [rows] = await pool.query('SELECT * FROM events WHERE id = ?', [result.insertId]);
    return res.status(201).json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { error, values } = parseEvent(req.body);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'UPDATE events SET title = ?, type = ?, event_date = ?, weekly_days = ?, start_time = ?, end_time = ? WHERE id = ? AND user_id = ?',
      [values.title, values.type, values.eventDate, values.weeklyDays, values.start, values.end, req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Event not found' });
    const [rows] = await pool.query('SELECT * FROM events WHERE id = ?', [req.params.id]);
    return res.json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM events WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Event not found' });
    return res.status(204).end();
  } catch (err) { return next(err); }
});

module.exports = router;
