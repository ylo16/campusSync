const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseDateTime, toHHMM } = require('../validators');

const router = express.Router();
router.use(requireAuth);

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The browser sends its own local "now" so "today" matches the student's
// time zone instead of the server's.
router.get('/', async (req, res, next) => {
  try {
    const parsed = parseDateTime(req.query.now);
    if (!parsed) return res.status(400).json({ error: 'now must look like 2026-11-30T14:30' });
    const today = parsed.slice(0, 10);
    const dayName = DAY_NAMES[new Date(`${today}T00:00:00Z`).getUTCDay()];

    const [courses] = await pool.query(
      'SELECT id, name, start_time, end_time FROM courses WHERE user_id = ? AND FIND_IN_SET(?, days)',
      [req.user.id, dayName],
    );
    const [events] = await pool.query(
      `SELECT id, title, type, start_time, end_time FROM events
       WHERE user_id = ? AND ((weekly_days IS NOT NULL AND FIND_IN_SET(?, weekly_days)) OR event_date = ?)`,
      [req.user.id, dayName, today],
    );

    const schedule = [
      ...courses.map((c) => ({ kind: 'class', title: c.name, start_time: toHHMM(c.start_time), end_time: toHHMM(c.end_time) })),
      ...events.map((e) => ({ kind: e.type, title: e.title, start_time: toHHMM(e.start_time), end_time: toHHMM(e.end_time) })),
    ].sort((a, b) => a.start_time.localeCompare(b.start_time));

    const [upcoming] = await pool.query(
      `SELECT a.id, a.title, a.due_date, a.priority, a.kind, a.estimated_hours, c.name AS course_name
       FROM assignments a LEFT JOIN courses c ON c.id = a.course_id
       WHERE a.user_id = ? AND a.completed = 0 AND a.due_date >= ? AND a.due_date < DATE_ADD(?, INTERVAL 7 DAY)
       ORDER BY a.due_date ASC`,
      [req.user.id, parsed, parsed],
    );
    const [[overdue]] = await pool.query(
      'SELECT COUNT(*) AS n FROM assignments WHERE user_id = ? AND completed = 0 AND due_date < ?',
      [req.user.id, parsed],
    );

    // Reminders: incomplete work that is not yet overdue but due within the student's lead time.
    // Exams use their own (usually longer) lead time.
    const [[settings]] = await pool.query(
      'SELECT reminders_enabled, reminder_hours, exam_reminder_hours FROM users WHERE id = ?',
      [req.user.id],
    );
    let reminders = [];
    if (settings.reminders_enabled) {
      const [due] = await pool.query(
        `SELECT a.id, a.title, a.due_date, a.kind, c.name AS course_name
         FROM assignments a LEFT JOIN courses c ON c.id = a.course_id
         WHERE a.user_id = ? AND a.completed = 0 AND a.due_date >= ?
           AND a.due_date <= DATE_ADD(?, INTERVAL IF(a.kind = 'exam', ?, ?) HOUR)
         ORDER BY a.due_date ASC`,
        [req.user.id, parsed, parsed, settings.exam_reminder_hours, settings.reminder_hours],
      );
      reminders = due.map((a) => ({
        id: a.id,
        title: a.title,
        kind: a.kind,
        course_name: a.course_name,
        due_date: a.due_date.slice(0, 16).replace(' ', 'T'),
      }));
    }

    res.json({
      date: today,
      day: dayName,
      schedule,
      upcoming: upcoming.map((a) => ({
        id: a.id,
        title: a.title,
        course_name: a.course_name,
        priority: a.priority,
        kind: a.kind,
        estimated_hours: a.estimated_hours === null ? null : Number(a.estimated_hours),
        due_date: a.due_date.slice(0, 16).replace(' ', 'T'),
      })),
      reminders,
      overdue_count: overdue.n,
    });
  } catch (err) { next(err); }
});

module.exports = router;
