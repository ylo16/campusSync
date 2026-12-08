const { validateItems, dateAppearsIn } = require('../src/syllabus');

const today = '2026-09-01';
const item = (over = {}) => ({
  title: 'Midterm exam', kind: 'exam', due_date: '2026-10-14', due_time: null,
  source_text: 'Midterm exam: Wednesday, October 14', confidence: 'high', ...over,
});

describe('dateAppearsIn', () => {
  test.each([
    ['Midterm Oct 14 in class', '2026-10-14'],
    ['Due 14 October', '2026-10-14'],
    ['Due 10/14', '2026-10-14'],
    ['Due 10-14-2026', '2026-10-14'],
    ['Due 2026-10-14', '2026-10-14'],
    ['Paper due Sept. 3rd', '2026-09-03'],
    ['Quiz on March 5', '2026-03-05'],
  ])('finds the date in "%s"', (text, date) => {
    expect(dateAppearsIn(text, date)).toBe(true);
  });

  test.each([
    ['Midterm Oct 14 in class', '2026-10-15'],
    ['Due 10/14', '2026-11-14'],
    ['Week 7 midterm', '2026-10-14'],
    ['Oct 140', '2026-10-14'],
  ])('does not match "%s" to %s', (text, date) => {
    expect(dateAppearsIn(text, date)).toBe(false);
  });
});

describe('validateItems', () => {
  test('a clear, explicit item passes without needing review', () => {
    const [ok] = validateItems([item()], { today });
    expect(ok.due_date).toBe('2026-10-14T23:59');
    expect(ok.needs_review).toBe(false);
    expect(ok.flags).toEqual(['time_assumed']);
  });

  test('an explicit time is kept and not flagged', () => {
    const [ok] = validateItems([item({ due_time: '14:30' })], { today });
    expect(ok.due_date).toBe('2026-10-14T14:30');
    expect(ok.flags).toEqual([]);
  });

  test('missing dates are flagged, never guessed', () => {
    const [x] = validateItems([item({ due_date: null, source_text: 'Final exam: TBD' })], { today });
    expect(x.due_date).toBe('');
    expect(x.flags).toContain('missing_date');
    expect(x.needs_review).toBe(true);
  });

  test('a week-only date is flagged so the student sets the real day', () => {
    const [x] = validateItems([item({ due_date: '2026-10-14', week_only: true, confidence: 'low' })], { today });
    expect(x.flags).toContain('week_only');
    expect(x.needs_review).toBe(true);
  });

  test('an item with no date gets the missing-date flag, not the week-only one', () => {
    const [x] = validateItems([item({ due_date: null, week_only: true, source_text: 'Due Friday by 11:59pm' })], { today });
    expect(x.flags).toContain('missing_date');
    expect(x.flags).not.toContain('week_only');
  });

  test('impossible dates are flagged', () => {
    const [x] = validateItems([item({ due_date: '2026-02-30' })], { today });
    expect(x.flags).toContain('invalid_date');
    expect(x.needs_review).toBe(true);
  });

  test('a date that is not in the quoted source text is flagged', () => {
    const [x] = validateItems([item({ due_date: '2026-10-21' })], { today });
    expect(x.flags).toContain('date_not_in_source');
    expect(x.needs_review).toBe(true);
  });

  test('low confidence, missing source, and out-of-range dates are flagged', () => {
    const [low] = validateItems([item({ confidence: 'low' })], { today });
    expect(low.flags).toContain('low_confidence');
    const [nosrc] = validateItems([item({ source_text: '' })], { today });
    expect(nosrc.flags).toContain('missing_source');
    const [far] = validateItems([item({ due_date: '2031-10-14', source_text: 'Oct 14, 2031' })], { today });
    expect(far.flags).toContain('out_of_range');
  });

  test('drops entries with no title and fixes unknown kinds', () => {
    const out = validateItems([item({ title: '  ' }), item({ kind: 'party' }), null], { today });
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('assignment');
  });
});

describe('AI call retries', () => {
  const { extractSyllabus } = require('../src/syllabus');
  const okBody = { candidates: [{ content: { parts: [{ text: '[]' }] } }] };

  afterEach(() => { delete global.fetch; });

  test('a temporary 503 is retried and then succeeds', async () => {
    
    let calls = 0;
    global.fetch = jest.fn(async () => {
      calls += 1;
      if (calls === 1) return { ok: false, status: 503, text: async () => 'busy' };
      return { ok: true, json: async () => okBody };
    });
    const promise = extractSyllabus(Buffer.from('x'), { apiKey: 'k', today: '2026-10-01' });
    
    await expect(promise).resolves.toEqual([]);
    expect(calls).toBe(2);
    
  });

  test('a billing error is not retried', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 402, text: async () => 'no credits' }));
    await expect(extractSyllabus(Buffer.from('x'), { apiKey: 'k', today: '2026-10-01' })).rejects.toMatchObject({ status: 402 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
