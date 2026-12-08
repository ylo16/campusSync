const crypto = require('crypto');
const { request, app, pool, setupDatabase, closeDatabase } = require('./helpers');

jest.mock('../src/mailer', () => ({ sendResetEmail: jest.fn().mockResolvedValue(true), mailConfigured: () => true }));
const { sendResetEmail } = require('../src/mailer');

beforeAll(setupDatabase);
afterAll(closeDatabase);

const creds = { email: 'reset@example.edu', password: 'oldpassword1' };

async function requestToken() {
  sendResetEmail.mockClear();
  await request(app).post('/api/auth/forgot').send({ email: creds.email });
  const link = sendResetEmail.mock.calls[0][1];
  return link.split('reset=')[1];
}

describe('password reset', () => {
  beforeAll(async () => { await request(app).post('/api/auth/register').send(creds); });

  test('unknown email gets the same answer and sends nothing', async () => {
    sendResetEmail.mockClear();
    const res = await request(app).post('/api/auth/forgot').send({ email: 'nobody@example.edu' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/if an account exists/i);
    expect(sendResetEmail).not.toHaveBeenCalled();
  });

  test('invalid email is rejected', async () => {
    const res = await request(app).post('/api/auth/forgot').send({ email: 'nope' });
    expect(res.status).toBe(400);
  });

  test('a valid token sets a new password once, and the token stores only a hash', async () => {
    const token = await requestToken();
    const [rows] = await pool.query('SELECT token_hash FROM password_resets');
    expect(JSON.stringify(rows)).not.toContain(token);

    const ok = await request(app).post('/api/auth/reset').send({ token, password: 'newpassword1' });
    expect(ok.status).toBe(200);
    const oldLogin = await request(app).post('/api/auth/login').send(creds);
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app).post('/api/auth/login').send({ email: creds.email, password: 'newpassword1' });
    expect(newLogin.status).toBe(200);

    const reuse = await request(app).post('/api/auth/reset').send({ token, password: 'another12345' });
    expect(reuse.status).toBe(400);
  });

  test('expired and made-up tokens are rejected', async () => {
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE password_resets');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    const token = await requestToken();
    await pool.query('UPDATE password_resets SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE)');
    const expired = await request(app).post('/api/auth/reset').send({ token, password: 'newpassword2' });
    expect(expired.status).toBe(400);
    const fake = await request(app).post('/api/auth/reset').send({ token: crypto.randomBytes(32).toString('hex'), password: 'newpassword2' });
    expect(fake.status).toBe(400);
  });

  test('short new passwords are rejected', async () => {
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE password_resets');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    const token = await requestToken();
    const res = await request(app).post('/api/auth/reset').send({ token, password: 'short' });
    expect(res.status).toBe(400);
  });
});
