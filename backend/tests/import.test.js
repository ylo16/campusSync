process.env.GEMINI_API_KEY = 'test-key';
const { request, app, setupDatabase, newUser, closeDatabase } = require('./helpers');

beforeAll(setupDatabase);
afterAll(closeDatabase);
afterEach(() => jest.restoreAllMocks());

const PDF = Buffer.from('%PDF-1.4\nfake syllabus');
const NOW = '2026-09-01T09:00';

function mockGemini(items, status = 200) {
  return jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: status === 200,
    status,
    text: async () => 'error body',
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(items) }] } }] }),
  });
}

const upload = (auth, buffer = PDF, name = 'syllabus.pdf') =>
  auth(request(app).post('/api/import/syllabus')).field('now', NOW).attach('file', buffer, name);

describe('POST /api/import/syllabus', () => {
  test('returns validated items for review and saves nothing', async () => {
    const { auth } = await newUser();
    const spy = mockGemini([
      { title: 'Midterm', kind: 'exam', due_date: '2026-10-14', source_text: 'Midterm Oct 14', confidence: 'high' },
      { title: 'Final', kind: 'exam', due_date: null, source_text: 'Final: TBD', confidence: 'low' },
    ]);
    const res = await upload(auth);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(2);
    expect(res.body.needs_review).toBe(1);
    expect(res.body.items[1].flags).toEqual(expect.arrayContaining(['missing_date', 'low_confidence']));
    // the PDF was sent to the AI service with the key in a header, not in the URL
    const [url, options] = spy.mock.calls[0];
    expect(url).not.toMatch(/key=/);
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    expect((await auth(request(app).get('/api/assignments'))).body).toHaveLength(0);
  });

  test('rejects non-PDF files even if named .pdf', async () => {
    const { auth } = await newUser();
    const res = await upload(auth, Buffer.from('just some text'), 'fake.pdf');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/PDF/);
  });

  test('rejects files over 10 MB', async () => {
    const { auth } = await newUser();
    const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(10 * 1024 * 1024 + 10)]);
    const res = await upload(auth, big);
    expect(res.status).toBe(413);
  });

  test('requires login and a file', async () => {
    expect((await request(app).post('/api/import/syllabus')).status).toBe(401);
    const { auth } = await newUser();
    expect((await auth(request(app).post('/api/import/syllabus')).field('now', NOW)).status).toBe(400);
  });

  test('shows friendly errors when the AI service is busy or fails', async () => {
    const { auth } = await newUser();
    mockGemini([], 429);
    const busy = await upload(auth);
    expect(busy.status).toBe(502);
    expect(busy.body.error).toMatch(/busy/i);
    jest.restoreAllMocks();
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }) });
    const bad = await upload(auth);
    expect(bad.status).toBe(502);
  });
});

describe('POST /api/import/confirm', () => {
  const good = { title: 'Midterm', kind: 'exam', due_date: '2026-10-14T23:59' };

  test('saves confirmed items to the chosen course', async () => {
    const { auth } = await newUser();
    const course = await auth(request(app).post('/api/courses')).send({ name: 'Bio', days: ['Fri'], start_time: '09:00', end_time: '10:00' });
    const res = await auth(request(app).post('/api/import/confirm')).send({ course_id: course.body.id, items: [good, { ...good, title: 'Quiz 1', kind: 'quiz' }] });
    expect(res.status).toBe(201);
    expect(res.body.imported).toBe(2);
    const list = await auth(request(app).get('/api/assignments'));
    expect(list.body.map((a) => a.title)).toEqual(['Midterm', 'Quiz 1']);
    expect(list.body[0].kind).toBe('exam');
    expect(list.body[0].course_name).toBe('Bio');
  });

  test('flagged items cannot be saved until the student marks them reviewed', async () => {
    const { auth } = await newUser();
    const flagged = { ...good, needs_review: true };
    expect((await auth(request(app).post('/api/import/confirm')).send({ items: [flagged] })).status).toBe(400);
    expect((await auth(request(app).post('/api/import/confirm')).send({ items: [{ ...flagged, reviewed: true }] })).status).toBe(201);
  });

  test('rejects bad dates, empty lists, and other students\' courses', async () => {
    const a = await newUser();
    const b = await newUser();
    expect((await a.auth(request(app).post('/api/import/confirm')).send({ items: [{ ...good, due_date: '' }] })).status).toBe(400);
    expect((await a.auth(request(app).post('/api/import/confirm')).send({ items: [] })).status).toBe(400);
    const course = await a.auth(request(app).post('/api/courses')).send({ name: 'Bio', days: ['Fri'], start_time: '09:00', end_time: '10:00' });
    expect((await b.auth(request(app).post('/api/import/confirm')).send({ course_id: course.body.id, items: [good] })).status).toBe(400);
  });
});
