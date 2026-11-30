const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateCredentials(email, password) {
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'Please enter a valid email address';
  }
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  return null;
}

router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const problem = validateCredentials(email, password);
    if (problem) return res.status(400).json({ error: problem });

    const normalized = email.trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [normalized]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [normalized, hash],
    );
    const user = { id: result.insertId, email: normalized };
    return res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const normalized = email.trim().toLowerCase();
    const [rows] = await pool.query(
      'SELECT id, email, password_hash FROM users WHERE email = ?',
      [normalized],
    );
    const valid = rows.length > 0 && (await bcrypt.compare(password, rows[0].password_hash));
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect email or password' });
    }
    const user = { id: rows[0].id, email: rows[0].email };
    return res.json({ token: signToken(user), user });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
