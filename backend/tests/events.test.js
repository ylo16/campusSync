const { request, app, setupDatabase, newUser, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);

describe('events', () => {
  test('creates a weekly practice and a one-time game', async () => {
    const { auth } = await newUser();
    const weekly = await auth(request(app).post('/api/events')).send({
      title: 'Soccer practice', type: 'practice', repeat: 'weekly', days: ['Tue', 'Thu'], start_time: '16:00', end_time: '18:00',
    });
    expect(weekly.status).toBe(201);
    expect(weekly.body.repeat).toBe('weekly');
    expect(weekly.body.days).toEqual(['Tue', 'Thu']);

    const once = await auth(request(app).post('/api/events')).send({
      title: 'Home game', type: 'game', repeat: 'once', event_date: '2026-12-05', start_time: '13:00', end_time: '15:00',
    });
    expect(once.status).toBe(201);
    expect(once.body.event_date).toBe('2026-12-05');
  });

  test('rejects an unknown type and a weekly event with no days', async () => {
    const { auth } = await newUser();
    const badType = await auth(request(app).post('/api/events')).send({
      title: 'X', type: 'party', repeat: 'once', event_date: '2026-12-05', start_time: '13:00', end_time: '15:00',
    });
    expect(badType.status).toBe(400);
    const noDays = await auth(request(app).post('/api/events')).send({
      title: 'X', type: 'work', repeat: 'weekly', days: [], start_time: '13:00', end_time: '15:00',
    });
    expect(noDays.status).toBe(400);
  });

  test('events are private to their owner', async () => {
    const a = await newUser();
    const b = await newUser();
    const created = await a.auth(request(app).post('/api/events')).send({
      title: 'Shift', type: 'work', repeat: 'weekly', days: ['Sat'], start_time: '09:00', end_time: '13:00',
    });
    expect((await b.auth(request(app).get('/api/events'))).body).toHaveLength(0);
    expect((await b.auth(request(app).delete(`/api/events/${created.body.id}`))).status).toBe(404);
  });
});
