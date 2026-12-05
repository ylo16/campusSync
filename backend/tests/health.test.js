const { request, app, closeDatabase } = require('./helpers');

afterAll(closeDatabase);

test('health endpoint reports the database is up', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body.db).toBe('up');
});

test('unknown API routes return JSON 404', async () => {
  const res = await request(app).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body.error).toBeTruthy();
});
