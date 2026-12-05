const { request, app, setupDatabase, newUser, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);

const NOW = '2026-11-30T09:00';
const add = (auth, body) => auth(request(app).post('/api/assignments')).send({ priority: 'medium', ...body });

describe('settings', () => {
  test('defaults, update, and validation', async () => {
    const { auth } = await newUser();
    const def = await auth(request(app).get('/api/settings'));
    expect(def.body).toEqual({ reminders_enabled: true, reminder_hours: 24, exam_reminder_hours: 72 });

    const upd = await auth(request(app).put('/api/settings')).send({ reminders_enabled: true, reminder_hours: 48, exam_reminder_hours: 168 });
    expect(upd.body.reminder_hours).toBe(48);

    expect((await auth(request(app).put('/api/settings')).send({ reminders_enabled: true, reminder_hours: 0, exam_reminder_hours: 72 })).status).toBe(400);
    expect((await auth(request(app).put('/api/settings')).send({ reminders_enabled: 'yes', reminder_hours: 24, exam_reminder_hours: 72 })).status).toBe(400);
    expect((await request(app).get('/api/settings')).status).toBe(401);
  });
});

describe('dashboard reminders', () => {
  test('uses the lead time per type and skips completed, overdue, and far-off work', async () => {
    const { auth } = await newUser();
    await add(auth, { title: 'Due in 10h', due_date: '2026-11-30T19:00' });
    await add(auth, { title: 'Due in 3 days', due_date: '2026-12-03T09:00' });
    await add(auth, { title: 'Exam in 2 days', due_date: '2026-12-02T09:00', kind: 'exam' });
    await add(auth, { title: 'Exam in 5 days', due_date: '2026-12-05T09:00', kind: 'exam' });
    await add(auth, { title: 'Overdue', due_date: '2026-11-29T09:00' });
    const done = await add(auth, { title: 'Already done', due_date: '2026-11-30T12:00' });
    await auth(request(app).patch(`/api/assignments/${done.body.id}/complete`)).send({ completed: true });

    const res = await auth(request(app).get(`/api/dashboard?now=${NOW}`));
    // defaults: 24h for assignments, 72h for exams
    expect(res.body.reminders.map((r) => r.title)).toEqual(['Due in 10h', 'Exam in 2 days']);

    await auth(request(app).put('/api/settings')).send({ reminders_enabled: true, reminder_hours: 96, exam_reminder_hours: 168 });
    const wider = await auth(request(app).get(`/api/dashboard?now=${NOW}`));
    expect(wider.body.reminders.map((r) => r.title)).toEqual(['Due in 10h', 'Exam in 2 days', 'Due in 3 days', 'Exam in 5 days']);
  });

  test('turning reminders off empties the list', async () => {
    const { auth } = await newUser();
    await add(auth, { title: 'Soon', due_date: '2026-11-30T12:00' });
    await auth(request(app).put('/api/settings')).send({ reminders_enabled: false, reminder_hours: 24, exam_reminder_hours: 72 });
    const res = await auth(request(app).get(`/api/dashboard?now=${NOW}`));
    expect(res.body.reminders).toEqual([]);
  });

  test('assignments accept a kind and reject unknown ones', async () => {
    const { auth } = await newUser();
    const ok = await add(auth, { title: 'Midterm', due_date: '2026-12-10T10:00', kind: 'exam' });
    expect(ok.body.kind).toBe('exam');
    const bad = await add(auth, { title: 'X', due_date: '2026-12-10T10:00', kind: 'party' });
    expect(bad.status).toBe(400);
  });
});

describe('planner endpoint', () => {
  test('returns a 7-day plan that avoids classes and warns on overload', async () => {
    const { auth } = await newUser();
    await auth(request(app).post('/api/courses')).send({ name: 'CS 301', days: ['Mon'], start_time: '08:00', end_time: '12:00' });
    await add(auth, { title: 'Huge', due_date: '2026-12-01T10:00', estimated_hours: 30 });
    const res = await auth(request(app).get(`/api/planner?now=${NOW}`));
    expect(res.status).toBe(200);
    expect(res.body.days).toHaveLength(7);
    expect(res.body.days[0].blocks.every((b) => b.start >= '12:00')).toBe(true);
    expect(res.body.crunch.level).toBe('over');
    expect((await request(app).get(`/api/planner?now=${NOW}`)).status).toBe(401);
    expect((await auth(request(app).get('/api/planner?now=bad'))).status).toBe(400);
  });
});
