require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/health', require('./routes/health'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/courses', require('./routes/courses'));
app.use('/api/events', require('./routes/events'));
app.use('/api/assignments', require('./routes/assignments'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/planner', require('./routes/planner'));
app.use('/api/import', require('./routes/import'));

// Single-container mode: if a built frontend sits in ./public (the root
// Dockerfile puts it there), serve it and fall back to index.html for the SPA.
const publicDir = process.env.STATIC_DIR || path.join(__dirname, '..', 'public');
const hasFrontend = fs.existsSync(path.join(publicDir, 'index.html'));

// Unknown API routes and unexpected errors return JSON, never HTML.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
if (hasFrontend) {
  app.use(express.static(publicDir));
  app.get('*', (req, res) => res.sendFile(path.join(publicDir, 'index.html')));
}
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

module.exports = app;
