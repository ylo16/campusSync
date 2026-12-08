const express = require('express');
const multer = require('multer');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { parseDateTime } = require('../validators');
const { extractSyllabus, validateItems, KINDS } = require('../syllabus');

const router = express.Router();
router.use(requireAuth);

const MAX_BYTES = 10 * 1024 * 1024;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

const todayFrom = (value) => {
  const parsed = parseDateTime(value);
  return parsed ? parsed.slice(0, 10) : null;
};

// Step 1: upload a syllabus PDF. Nothing is saved; the student gets items to review.
router.post('/syllabus', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'That file is larger than 10 MB. Try a smaller PDF.' });
    if (err) return next(err);
    return next();
  });
}, async (req, res, next) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return res.status(503).json({ error: 'AI import is not set up on this server yet' });
    if (!req.file) return res.status(400).json({ error: 'Choose a PDF file to upload' });
    // Check the file's real first bytes, not just the name or the type the browser claims.
    if (req.file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
      return res.status(400).json({ error: 'Only PDF files are accepted' });
    }
    const today = todayFrom(req.body.now);
    if (!today) return res.status(400).json({ error: 'now must look like 2026-11-30T14:30' });

    const items = await extractSyllabus(req.file.buffer, { apiKey, today });
    return res.json({ items, count: items.length, needs_review: items.filter((i) => i.needs_review).length });
  } catch (err) {
    if (err.status) {
      console.error('Gemini error', err.status, err.detail);
      let message = err.status === 429
        ? 'The AI service is busy right now. Wait a minute and try again.'
        : 'The AI service could not read that file. Try again or add the dates by hand.';
      if (err.status === 402 || err.status === 401 || err.status === 403) {
        message = 'AI import is unavailable because of a problem with the server\'s AI account. Add your dates by hand for now.';
      }
      return res.status(502).json({ error: message });
    }
    if (/JSON|list/.test(err.message)) return res.status(502).json({ error: 'The AI gave an unreadable answer. Try again.' });
    return next(err);
  }
});

// Step 2: the student confirms. Every item is re-checked here, so a tampered request cannot
// save a bad date, and flagged items must be explicitly marked as reviewed.
router.post('/confirm', async (req, res, next) => {
  try {
    const { items, course_id: courseId } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Nothing to import' });
    if (items.length > 200) return res.status(400).json({ error: 'Too many items in one import' });

    let course = null;
    if (courseId !== undefined && courseId !== null && courseId !== '') {
      const [rows] = await pool.query('SELECT id FROM courses WHERE id = ? AND user_id = ?', [courseId, req.user.id]);
      if (rows.length === 0) return res.status(400).json({ error: 'That course does not exist' });
      course = rows[0].id;
    }

    const clean = [];
    for (const [index, item] of items.entries()) {
      const label = `Item ${index + 1}`;
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      if (!title) return res.status(400).json({ error: `${label}: title is required` });
      const due = parseDateTime(item.due_date);
      if (!due) return res.status(400).json({ error: `${label}: enter a valid due date` });
      if (!KINDS.includes(item.kind)) return res.status(400).json({ error: `${label}: type must be assignment, exam, quiz, or project` });
      if (item.needs_review && item.reviewed !== true) {
        return res.status(400).json({ error: `${label}: check this item's date against the syllabus before saving it` });
      }
      clean.push([req.user.id, course, title.slice(0, 255), due, item.kind === 'exam' ? 'high' : 'medium', item.kind]);
    }

    await pool.query(
      'INSERT INTO assignments (user_id, course_id, title, due_date, priority, kind) VALUES ?',
      [clean],
    );
    return res.status(201).json({ imported: clean.length });
  } catch (err) { return next(err); }
});

module.exports = router;
