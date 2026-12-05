const { request, app, setupDatabase, newUser, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);

const base = { title: 'Problem set 4', due_date: '2026-12-02T23:59', priority: 'high', estimated_hours: 3 };

describe('assignments', () => {
  test('create, complete, filter, delete', async () => {
    const { auth } = await newUser();
    const a = await auth(request(app).post('/api/assignments')).send(base);
    expect(a.status).toBe(201);
    expect(a.body.completed).toBe(false);
    expect(a.body.due_date).toBe('2026-12-02T23:59');

    await auth(request(app).post('/api/assignments')).send({ ...base, title: 'Essay', due_date: '2026-12-01T12:00', priority: 'low' });

    const done = await auth(request(app).patch(`/api/assignments/${a.body.id}/complete`)).send({ completed: true });
    expect(done.body.completed).toBe(true);

    const incomplete = await auth(request(app).get('/api/assignments?status=incomplete'));
    expect(incomplete.body.map((x) => x.title)).toEqual(['Essay']);
    const complete = await auth(request(app).get('/api/assignments?status=complete'));
    expect(complete.body.map((x) => x.title)).toEqual(['Problem set 4']);

    // sorted soonest first
    const all = await auth(request(app).get('/api/assignments'));
    expect(all.body.map((x) => x.title)).toEqual(['Essay', 'Problem set 4']);

    expect((await auth(request(app).delete(`/api/assignments/${a.body.id}`))).status).toBe(204);
  });

  test('validates priority, hours, and impossible dates', async () => {
    const { auth } = await newUser();
    expect((await auth(request(app).post('/api/assignments')).send({ ...base, priority: 'urgent' })).status).toBe(400);
    expect((await auth(request(app).post('/api/assignments')).send({ ...base, estimated_hours: 500 })).status).toBe(400);
    expect((await auth(request(app).post('/api/assignments')).send({ ...base, due_date: '2026-02-30T10:00' })).status).toBe(400);
    expect((await auth(request(app).post('/api/assignments')).send({ ...base, title: '  ' })).status).toBe(400);
  });

  test('cannot attach work to another student\'s course', async () => {
    const a = await newUser();
    const b = await newUser();
    const course = await a.auth(request(app).post('/api/courses')).send({ name: 'Bio', days: ['Fri'], start_time: '09:00', end_time: '10:00' });
    const res = await b.auth(request(app).post('/api/assignments')).send({ ...base, course_id: course.body.id });
    expect(res.status).toBe(400);
  });

  test('filters by course', async () => {
    const { auth } = await newUser();
    const c1 = await auth(request(app).post('/api/courses')).send({ name: 'Bio', days: ['Fri'], start_time: '09:00', end_time: '10:00' });
    await auth(request(app).post('/api/assignments')).send({ ...base, title: 'Lab', course_id: c1.body.id });
    await auth(request(app).post('/api/assignments')).send({ ...base, title: 'Other' });
    const res = await auth(request(app).get(`/api/assignments?course_id=${c1.body.id}`));
    expect(res.body.map((x) => x.title)).toEqual(['Lab']);
    expect(res.body[0].course_name).toBe('Bio');
  });
});
