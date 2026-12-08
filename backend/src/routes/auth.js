const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { sendResetEmail } = require('../mailer');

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

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const GENERIC = { message: 'If an account exists for that email, a reset link has been sent.' };

// Always answers the same way so the form cannot be used to find out which emails have accounts.
router.post('/forgot', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    const [rows] = await pool.query('SELECT id, email FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (rows.length > 0) {
      const user = rows[0];
      // At most one email per minute per account.
      const [recent] = await pool.query(
        'SELECT 1 FROM password_resets WHERE user_id = ? AND created_at > (NOW() - INTERVAL 1 MINUTE)',
        [user.id],
      );
      if (recent.length === 0) {
        const token = crypto.randomBytes(32).toString('hex');
        await pool.query(
          'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR))',
          [user.id, sha256(token)],
        );
        const base = (process.env.APP_URL || '').replace(/\/$/, '');
        try {
          await sendResetEmail(user.email, `${base}/?reset=${token}`);
        } catch (mailErr) {
          console.error('Reset email failed:', mailErr.message);
        }
      }
    }
    return res.json(GENERIC);
  } catch (err) {
    return next(err);
  }
});

router.post('/reset', async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || token.length < 20) {
      return res.status(400).json({ error: 'This reset link is not valid' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    const [rows] = await pool.query(
      'SELECT id, user_id FROM password_resets WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()',
      [sha256(token)],
    );
    if (rows.length === 0) {
      return res.status(400).json({ error: 'This reset link has expired or was already used. Ask for a new one.' });
    }
    const hash = await bcrypt.hash(password, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, rows[0].user_id]);
    await pool.query('DELETE FROM password_resets WHERE user_id = ?', [rows[0].user_id]);
    return res.json({ message: 'Password updated. You can log in now.' });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
