const { request, app, setupDatabase, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);

describe('auth', () => {
  const creds = { email: 'alex@example.edu', password: 'password123' };

  test('register returns a token and hides the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(creds);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toMatch(/hash/i);
  });

  test('duplicate email is rejected with 409', async () => {
    const res = await request(app).post('/api/auth/register').send(creds);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already/i);
  });

  test('short passwords and bad emails are rejected', async () => {
    const short = await request(app).post('/api/auth/register').send({ email: 'b@example.edu', password: 'short' });
    expect(short.status).toBe(400);
    const bad = await request(app).post('/api/auth/register').send({ email: 'nope', password: 'password123' });
    expect(bad.status).toBe(400);
  });

  test('login works with the right password and fails with the wrong one', async () => {
    const ok = await request(app).post('/api/auth/login').send(creds);
    expect(ok.status).toBe(200);
    const bad = await request(app).post('/api/auth/login').send({ ...creds, password: 'wrongpassword' });
    expect(bad.status).toBe(401);
  });

  test('/me requires a valid token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const { body } = await request(app).post('/api/auth/login').send(creds);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(creds.email);
  });
});
