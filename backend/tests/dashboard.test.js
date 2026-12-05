const { request, app, setupDatabase, newUser, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);

describe('dashboard', () => {
  test('combines today\'s classes and events, and lists upcoming work', async () => {
    const { auth } = await newUser();
    // 2026-11-30 is a Monday
    await auth(request(app).post('/api/courses')).send({ name: 'CS 301', days: ['Mon'], start_time: '10:00', end_time: '11:15' });
    await auth(request(app).post('/api/events')).send({ title: 'Practice', type: 'practice', repeat: 'weekly', days: ['Mon'], start_time: '16:00', end_time: '18:00' });
    await auth(request(app).post('/api/events')).send({ title: 'Tuesday shift', type: 'work', repeat: 'weekly', days: ['Tue'], start_time: '09:00', end_time: '12:00' });
    await auth(request(app).post('/api/assignments')).send({ title: 'Past due', due_date: '2026-11-20T23:59', priority: 'high' });
    await auth(request(app).post('/api/assignments')).send({ title: 'Soon', due_date: '2026-12-02T23:59', priority: 'medium' });
    await auth(request(app).post('/api/assignments')).send({ title: 'Far', due_date: '2026-12-25T23:59', priority: 'low' });

    const res = await auth(request(app).get('/api/dashboard?now=2026-11-30T09:00'));
    expect(res.status).toBe(200);
    expect(res.body.day).toBe('Mon');
    expect(res.body.schedule.map((s) => s.title)).toEqual(['CS 301', 'Practice']);
    expect(res.body.upcoming.map((a) => a.title)).toEqual(['Soon']);
    expect(res.body.overdue_count).toBe(1);
  });

  test('requires a valid now parameter and a login', async () => {
    const { auth } = await newUser();
    expect((await auth(request(app).get('/api/dashboard?now=nope'))).status).toBe(400);
    expect((await request(app).get('/api/dashboard?now=2026-11-30T09:00')).status).toBe(401);
  });
});
