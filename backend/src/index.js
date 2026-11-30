require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initSchema } = require('./schema');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/health', require('./routes/health'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/courses', require('./routes/courses'));
app.use('/api/events', require('./routes/events'));
app.use('/api/assignments', require('./routes/assignments'));
app.use('/api/dashboard', require('./routes/dashboard'));

// Unknown API routes and unexpected errors return JSON, never HTML.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

const port = Number(process.env.PORT || 4000);
// Listen first so Cloud Run sees the port open, then prepare the database.
app.listen(port, () => {
  console.log(`CampusSync API listening on port ${port}`);
  initSchema();
});
