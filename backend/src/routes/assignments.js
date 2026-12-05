const express = require('express');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseDateTime } = require('../validators');

const router = express.Router();
router.use(requireAuth);

const PRIORITIES = ['high', 'medium', 'low'];
const KINDS = ['assignment', 'exam', 'quiz', 'project'];

const SELECT = `SELECT a.*, c.name AS course_name
  FROM assignments a LEFT JOIN courses c ON c.id = a.course_id`;

const serialize = (row) => ({
  id: row.id,
  title: row.title,
  course_id: row.course_id,
  course_name: row.course_name || null,
  // 'YYYY-MM-DDTHH:MM' matches what a datetime-local input expects.
  due_date: row.due_date.slice(0, 16).replace(' ', 'T'),
  priority: row.priority,
  kind: row.kind,
  estimated_hours: row.estimated_hours === null ? null : Number(row.estimated_hours),
  completed: Boolean(row.completed),
});

async function parseAssignment(body, userId) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) return { error: 'Assignment title is required' };
  const due = parseDateTime(body.due_date);
  if (!due) return { error: 'Enter a valid due date and time' };
  const priority = body.priority || 'medium';
  if (!PRIORITIES.includes(priority)) return { error: 'Priority must be high, medium, or low' };

  const kind = body.kind || 'assignment';
  if (!KINDS.includes(kind)) return { error: 'Type must be assignment, exam, quiz, or project' };

  let hours = null;
  if (body.estimated_hours !== undefined && body.estimated_hours !== null && body.estimated_hours !== '') {
    hours = Number(body.estimated_hours);
    if (!Number.isFinite(hours) || hours < 0 || hours > 99.9) {
      return { error: 'Estimated hours must be between 0 and 99.9' };
    }
  }

  let courseId = null;
  if (body.course_id !== undefined && body.course_id !== null && body.course_id !== '') {
    const [rows] = await pool.query(
      'SELECT id FROM courses WHERE id = ? AND user_id = ?',
      [body.course_id, userId],
    );
    if (rows.length === 0) return { error: 'That course does not exist' };
    courseId = rows[0].id;
  }
  return { values: { title, due, priority, kind, hours, courseId } };
}

router.get('/', async (req, res, next) => {
  try {
    const where = ['a.user_id = ?'];
    const params = [req.user.id];
    if (req.query.course_id) {
      where.push('a.course_id = ?');
      params.push(req.query.course_id);
    }
    if (req.query.status === 'complete') where.push('a.completed = 1');
    if (req.query.status === 'incomplete') where.push('a.completed = 0');
    const [rows] = await pool.query(
      `${SELECT} WHERE ${where.join(' AND ')} ORDER BY a.due_date ASC, a.id ASC`,
      params,
    );
    res.json(rows.map(serialize));
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { error, values } = await parseAssignment(req.body || {}, req.user.id);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'INSERT INTO assignments (user_id, course_id, title, due_date, priority, kind, estimated_hours) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, values.courseId, values.title, values.due, values.priority, values.kind, values.hours],
    );
    const [rows] = await pool.query(`${SELECT} WHERE a.id = ?`, [result.insertId]);
    return res.status(201).json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { error, values } = await parseAssignment(req.body || {}, req.user.id);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'UPDATE assignments SET course_id = ?, title = ?, due_date = ?, priority = ?, kind = ?, estimated_hours = ? WHERE id = ? AND user_id = ?',
      [values.courseId, values.title, values.due, values.priority, values.kind, values.hours, req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Assignment not found' });
    const [rows] = await pool.query(`${SELECT} WHERE a.id = ?`, [req.params.id]);
    return res.json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

// Marks an assignment complete or incomplete without resending the whole record.
router.patch('/:id/complete', async (req, res, next) => {
  try {
    if (typeof (req.body || {}).completed !== 'boolean') {
      return res.status(400).json({ error: 'completed must be true or false' });
    }
    const [result] = await pool.query(
      'UPDATE assignments SET completed = ? WHERE id = ? AND user_id = ?',
      [req.body.completed ? 1 : 0, req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Assignment not found' });
    const [rows] = await pool.query(`${SELECT} WHERE a.id = ?`, [req.params.id]);
    return res.json(serialize(rows[0]));
  } catch (err) { return next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM assignments WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id],
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Assignment not found' });
    return res.status(204).end();
  } catch (err) { return next(err); }
});

module.exports = router;
