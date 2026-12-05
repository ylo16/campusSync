#!/usr/bin/env node
// Usage: GEMINI_API_KEY=... node scripts/evaluate-syllabi.js ./eval-syllabi
// Put pairs in the folder: spring-cs301.pdf and spring-cs301.key.json
// where the key is a hand-written list: [{ "title": "Midterm", "due_date": "2026-10-14" }, ...]
const fs = require('fs');
const path = require('path');
const { extractSyllabus } = require('../src/syllabus');
const { scoreExtraction } = require('../src/evaluate');

(async () => {
  const dir = process.argv[2];
  if (!dir || !process.env.GEMINI_API_KEY) {
    console.error('Usage: GEMINI_API_KEY=... node scripts/evaluate-syllabi.js <folder>');
    process.exit(1);
  }
  const today = new Date().toISOString().slice(0, 10);
  const totals = { total: 0, correct: 0, wrong_date: 0, missed: 0, extra: 0, wrong_but_flagged: 0 };
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.pdf')).sort()) {
    const keyPath = path.join(dir, file.replace(/\.pdf$/, '.key.json'));
    if (!fs.existsSync(keyPath)) { console.log(`${file}: no answer key, skipped`); continue; }
    const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
    const items = await extractSyllabus(fs.readFileSync(path.join(dir, file)), { apiKey: process.env.GEMINI_API_KEY, today });
    const score = scoreExtraction(key, items);
    console.log(`\n${file}: ${score.correct}/${score.total} dates correct (${score.date_accuracy}%), ${score.wrong_date} wrong, ${score.missed} missed, ${score.extra} extra, ${score.wrong_but_flagged} of the wrong ones were flagged for review`);
    for (const r of score.results.filter((x) => x.status !== 'correct')) {
      console.log(`  - ${r.title}: ${r.status}${r.expected ? ` (expected ${r.expected}, got ${r.got}${r.flagged ? ', flagged' : ', NOT flagged'})` : ''}`);
    }
    for (const k of Object.keys(totals)) totals[k] += score[k];
  }
  const pct = totals.total ? Math.round((totals.correct / totals.total) * 1000) / 10 : 0;
  console.log(`\nOVERALL: ${totals.correct}/${totals.total} due dates correct (${pct}%). Wrong dates: ${totals.wrong_date}, of which ${totals.wrong_but_flagged} were flagged for review. Missed: ${totals.missed}. Extra: ${totals.extra}.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
