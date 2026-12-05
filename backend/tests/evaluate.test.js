const { scoreExtraction } = require('../src/evaluate');

const key = [
  { title: 'Midterm exam', due_date: '2026-10-14' },
  { title: 'Problem Set 1', due_date: '2026-09-10' },
  { title: 'Final project', due_date: '2026-12-08' },
];
const got = (title, date, needs_review = false) => ({ title, due_date: `${date}T23:59`, needs_review });

test('counts correct, wrong-but-flagged, missed, and extra items', () => {
  const score = scoreExtraction(key, [
    got('Midterm Exam', '2026-10-14'),
    got('Problem set 1', '2026-09-11', true),
    got('Participation', '2026-09-01'),
  ]);
  expect(score.correct).toBe(1);
  expect(score.wrong_date).toBe(1);
  expect(score.wrong_but_flagged).toBe(1);
  expect(score.missed).toBe(1);
  expect(score.extra).toBe(1);
  expect(score.date_accuracy).toBe(33.3);
});

test('a perfect extraction scores 100 percent', () => {
  const score = scoreExtraction(key, key.map((k) => got(k.title, k.due_date)));
  expect(score.date_accuracy).toBe(100);
});
