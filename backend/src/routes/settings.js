const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const serialize = (row) => ({
  reminders_enabled: Boolean(row.reminders_enabled),
  reminder_hours: row.reminder_hours,
  exam_reminder_hours: row.exam_reminder_hours,
});

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT reminders_enabled, reminder_hours, exam_reminder_hours FROM users WHERE id = ?',
      [req.user.id],
    );
    res.json(serialize(rows[0]));
  } catch (err) { next(err); }
});

// How early to be reminded: assignments and exams can have different lead times (in hours).
router.put('/', async (req, res, next) => {
  try {
    const { reminders_enabled: enabled, reminder_hours: hours, exam_reminder_hours: examHours } = req.body || {};
    const validHours = (n) => Number.isInteger(n) && n >= 1 && n <= 720;
    if (typeof enabled !== 'boolean') return res.status(400).json({ error: 'reminders_enabled must be true or false' });
    if (!validHours(hours) || !validHours(examHours)) {
      return res.status(400).json({ error: 'Reminder times must be whole hours between 1 and 720' });
    }
    await pool.query(
      'UPDATE users SET reminders_enabled = ?, reminder_hours = ?, exam_reminder_hours = ? WHERE id = ?',
      [enabled ? 1 : 0, hours, examHours, req.user.id],
    );
    const [rows] = await pool.query(
      'SELECT reminders_enabled, reminder_hours, exam_reminder_hours FROM users WHERE id = ?',
      [req.user.id],
    );
    res.json(serialize(rows[0]));
  } catch (err) { next(err); }
});

module.exports = router;
