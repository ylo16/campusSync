const express = require('express');
const pool = require('../db');

const router = express.Router();

// Used by Docker, Cloud Run, and later CI/CD health checks.
router.get('/', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'up' });
  } catch (err) {
    res.status(503).json({ status: 'degraded', db: 'down' });
  }
});

module.exports = router;
