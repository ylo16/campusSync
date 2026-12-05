// Scores AI extraction against a hand-made answer key so accuracy is measured, not assumed.
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

function similar(a, b) {
  const wa = new Set(norm(a).split(' ').filter(Boolean));
  const wb = new Set(norm(b).split(' ').filter(Boolean));
  if (wa.size === 0 || wb.size === 0) return false;
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / Math.min(wa.size, wb.size) >= 0.6;
}

/**
 * key:   [{ title, due_date: 'YYYY-MM-DD' }]  written by hand from the real syllabus
 * items: output of validateItems
 * Returns counts and the specific misses so prompts can be improved.
 */
function scoreExtraction(key, items) {
  const used = new Set();
  const results = key.map((k) => {
    const idx = items.findIndex((it, i) => !used.has(i) && similar(k.title, it.title));
    if (idx === -1) return { title: k.title, status: 'missed' };
    used.add(idx);
    const got = items[idx];
    const correct = got.due_date.slice(0, 10) === k.due_date;
    return { title: k.title, status: correct ? 'correct' : 'wrong_date', expected: k.due_date, got: got.due_date.slice(0, 10), flagged: got.needs_review };
  });
  const extras = items.filter((_, i) => !used.has(i)).map((i) => i.title);
  const correct = results.filter((r) => r.status === 'correct').length;
  const wrong = results.filter((r) => r.status === 'wrong_date');
  return {
    total: key.length,
    correct,
    wrong_date: wrong.length,
    missed: results.filter((r) => r.status === 'missed').length,
    extra: extras.length,
    // The safety measure that matters most: wrong dates the student was warned about.
    wrong_but_flagged: wrong.filter((r) => r.flagged).length,
    date_accuracy: key.length ? Math.round((correct / key.length) * 1000) / 10 : 0,
    results,
    extras,
  };
}

module.exports = { scoreExtraction, similar };
