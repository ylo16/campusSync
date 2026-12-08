// Shared test setup. Tests run against a real MySQL database named
// campussync_test (a MySQL service container in CI, a local one otherwise).
process.env.DB_NAME = process.env.DB_NAME_TEST || 'campussync_test';
process.env.JWT_SECRET = 'test-secret';
process.env.AI_RETRY_DELAY_MS = '0';

const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/db');
const { initSchema } = require('../src/schema');

let counter = 0;

async function setupDatabase() {
  await initSchema(3, 1000);
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of ['password_resets', 'assignments', 'events', 'courses', 'users']) {
    // eslint-disable-next-line no-await-in-loop
    await pool.query(`TRUNCATE TABLE ${table}`);
  }
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
}

// Registers a fresh user and returns a supertest agent helper with the token.
async function newUser() {
  counter += 1;
  const email = `student${counter}-${Date.now()}@example.edu`;
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123' });
  const token = res.body.token;
  const auth = (req) => req.set('Authorization', `Bearer ${token}`);
  return { email, token, auth };
}

async function closeDatabase() {
  await pool.end();
}

module.exports = { request, app, pool, setupDatabase, newUser, closeDatabase };
