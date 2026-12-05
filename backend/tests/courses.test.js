const { request, app, setupDatabase, newUser, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);

const course = { name: 'CS 301', instructor: 'Dr. Lee', days: ['Wed', 'Mon'], start_time: '10:00', end_time: '11:15' };

describe('courses', () => {
  test('requires login', async () => {
    expect((await request(app).get('/api/courses')).status).toBe(401);
  });

  test('create, list, update, delete', async () => {
    const { auth } = await newUser();
    const created = await auth(request(app).post('/api/courses')).send(course);
    expect(created.status).toBe(201);
    expect(created.body.days).toEqual(['Mon', 'Wed']);

    const list = await auth(request(app).get('/api/courses'));
    expect(list.body).toHaveLength(1);

    const updated = await auth(request(app).put(`/api/courses/${created.body.id}`)).send({ ...course, name: 'CS 302' });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe('CS 302');

    const del = await auth(request(app).delete(`/api/courses/${created.body.id}`));
    expect(del.status).toBe(204);
    expect((await auth(request(app).get('/api/courses'))).body).toHaveLength(0);
  });

  test('rejects an end time before the start time', async () => {
    const { auth } = await newUser();
    const res = await auth(request(app).post('/api/courses')).send({ ...course, end_time: '09:00' });
    expect(res.status).toBe(400);
  });

  test('students cannot see or change each other\'s courses', async () => {
    const a = await newUser();
    const b = await newUser();
    const created = await a.auth(request(app).post('/api/courses')).send(course);
    expect((await b.auth(request(app).get('/api/courses'))).body).toHaveLength(0);
    expect((await b.auth(request(app).put(`/api/courses/${created.body.id}`)).send(course)).status).toBe(404);
    expect((await b.auth(request(app).delete(`/api/courses/${created.body.id}`))).status).toBe(404);
  });
});
