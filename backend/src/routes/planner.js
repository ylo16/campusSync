const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseDateTime, toHHMM } = require('../validators');
const { buildPlan, addDays, weekdayName, toMinutes } = require('../planner');

const router = express.Router();
router.use(requireAuth);

// Suggested study blocks for the next 7 days, placed only in free time around classes,
// practices, and shifts, plus a crunch-week warning when there is too much work.
router.get('/', async (req, res, next) => {
  try {
    const parsed = parseDateTime(req.query.now);
    if (!parsed) return res.status(400).json({ error: 'now must look like 2026-11-30T14:30' });
    const now = parsed.slice(0, 16).replace(' ', 'T');
    const today = now.slice(0, 10);

    const [courses] = await pool.query('SELECT days, start_time, end_time FROM courses WHERE user_id = ?', [req.user.id]);
    const [events] = await pool.query(
      'SELECT weekly_days, event_date, start_time, end_time FROM events WHERE user_id = ?',
      [req.user.id],
    );
    const busy = {};
    for (let i = 0; i < 7; i += 1) {
      const date = addDays(today, i);
      const day = weekdayName(date);
      busy[date] = [
        ...courses.filter((c) => c.days.split(',').includes(day)),
        ...events.filter((e) => (e.weekly_days && e.weekly_days.split(',').includes(day)) || e.event_date === date),
      ].map((x) => [toMinutes(toHHMM(x.start_time)), toMinutes(toHHMM(x.end_time))]);
    }

    const [rows] = await pool.query(
      'SELECT id, title, due_date, priority, kind, estimated_hours, completed FROM assignments WHERE user_id = ? AND completed = 0',
      [req.user.id],
    );
    const assignments = rows.map((a) => ({
      id: a.id,
      title: a.title,
      due_date: a.due_date.slice(0, 16).replace(' ', 'T'),
      priority: a.priority,
      kind: a.kind,
      estimated_hours: a.estimated_hours === null ? null : Number(a.estimated_hours),
      completed: false,
    }));
    res.json(buildPlan({ now, busy, assignments }));
  } catch (err) { next(err); }
});

module.exports = router;
