// AI syllabus import. Accuracy matters more than speed here: a wrong date is worse than no date,
// so the model must quote its source, and everything it returns is checked before a student sees it.
// AI-assisted: the Gemini request shape and prompt were drafted with an AI tool; the validation
// rules below (source-text date check, range check, flags) are my own additions after testing.

const { parseDateTime } = require('./validators');

const KINDS = ['assignment', 'exam', 'quiz', 'project'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      kind: { type: 'STRING', enum: KINDS },
      due_date: { type: 'STRING', nullable: true, description: 'YYYY-MM-DD, or null if the syllabus gives no clear date' },
      due_time: { type: 'STRING', nullable: true, description: 'HH:MM in 24-hour time, or null if no time is given' },
      week_only: { type: 'BOOLEAN', description: 'true if the syllabus only gives the week (for example "week beginning Sept 8") and not the exact day' },
      source_text: { type: 'STRING', description: 'The exact words from the syllabus this item came from' },
      confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
    },
    required: ['title', 'kind', 'due_date', 'source_text', 'confidence'],
  },
};

function buildPrompt(today) {
  return `You are extracting graded work and deadlines from a college course syllabus.

Return a JSON array. Include every assignment, homework, in-class assignment, quiz, exam, project, paper, and presentation that has or may have a due date, including numbered items such as "Homework 3" that are listed in a weekly schedule. Do not include readings, lectures, office hours, attendance, or holidays.

Rules:
- Today's date is ${today}. If the syllabus gives no year, use the year that puts the date closest to today.
- due_date must be YYYY-MM-DD. If the syllabus gives no clear date (for example "TBD", "see Canvas", or only a week number with no calendar), use null. Never guess.
- If a weekly schedule lists two or more class dates for the week (for example "10/7 & 10/9") and does not say which day the item is due, use the last of those dates, set week_only to true, and set confidence to medium. Put the date text in source_text.
- Many schedules list only the week a test or assignment falls in ("Week beginning Sept 8", or a test listed between two weeks). In that case set due_date to the first day of that week, set week_only to true, and set confidence to low. If it is unclear which of two weeks the item belongs to, say so in source_text. Set week_only to false when an exact day is written out.
- due_time is HH:MM in 24-hour time only if the syllabus states a time, otherwise null.
- kind is exam for midterms and finals, quiz for quizzes, project for projects, papers and presentations, otherwise assignment.
- source_text must be the exact words copied from the syllabus that support the title and date (under 200 characters).
- confidence is high only when the date is written out explicitly next to the item, medium when you combined information from more than one place, and low when you are unsure.`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Google sometimes answers 503 (high demand) or 429 (rate limit) for a moment. Try up to 3 times.
async function callGemini(pdfBuffer, options, { attempts = 3, delayMs = Number(process.env.AI_RETRY_DELAY_MS ?? 2000) } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await callGeminiOnce(pdfBuffer, options);
    } catch (err) {
      const retryable = err.status === 503 || err.status === 429;
      if (!retryable || attempt >= attempts) throw err;
      // eslint-disable-next-line no-await-in-loop
      await sleep(delayMs * attempt);
    }
  }
}

async function callGeminiOnce(pdfBuffer, { apiKey, model, today }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{
        parts: [
          { inline_data: { mime_type: 'application/pdf', data: pdfBuffer.toString('base64') } },
          { text: buildPrompt(today) },
        ],
      }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    const err = new Error(`AI service returned ${res.status}`);
    err.status = res.status;
    err.detail = detail.slice(0, 300);
    throw err;
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('The AI returned something that was not valid JSON'); }
  if (!Array.isArray(parsed)) throw new Error('The AI response was not a list');
  return parsed;
}

// Does the quoted source text actually mention this calendar date? Catches the model
// inventing or shifting a date: "Oct 14", "14 October", "10/14", "10-14-2026", or "2026-10-14".
function dateAppearsIn(sourceText, dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const text = ` ${sourceText.toLowerCase()} `;
  const month = MONTHS[m - 1];
  const abbr = month.slice(0, 3);
  const day = `0?${d}(?:st|nd|rd|th)?`;
  const monthWord = `(?:${month}|${abbr}\\.?${month === 'september' ? '|sept\\.?' : ''})`;
  const patterns = [
    new RegExp(`\\b${monthWord}\\s+${day}\\b`),
    new RegExp(`\\b${day}\\s+(?:of\\s+)?${monthWord}\\b`),
    new RegExp(`\\b0?${m}\\s*[/.-]\\s*0?${d}\\b`),
    new RegExp(`\\b${y}-0?${m}-0?${d}\\b`),
  ];
  return patterns.some((p) => p.test(text));
}

const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Turns raw model output into reviewable items. Never throws on bad items: it flags them.
 * flags: week_only, missing_date, invalid_date, date_not_in_source, missing_source, low_confidence,
 *        out_of_range, time_assumed
 */
function validateItems(raw, { today }) {
  const items = [];
  for (const entry of raw) {
    if (!entry || typeof entry.title !== 'string' || !entry.title.trim()) continue;
    const flags = [];
    const kind = KINDS.includes(entry.kind) ? entry.kind : 'assignment';
    const source = typeof entry.source_text === 'string' ? entry.source_text.trim().slice(0, 300) : '';
    if (!source) flags.push('missing_source');

    let dueDate = '';
    const rawDate = typeof entry.due_date === 'string' ? entry.due_date.trim() : '';
    if (!rawDate) {
      flags.push('missing_date');
    } else {
      const time = typeof entry.due_time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(entry.due_time) ? entry.due_time : null;
      const parsed = parseDateTime(`${rawDate}T${time || '23:59'}`);
      if (!parsed) flags.push('invalid_date');
      else {
        dueDate = parsed.slice(0, 16).replace(' ', 'T');
        if (!time) flags.push('time_assumed');
        if (source && entry.week_only !== true && !dateAppearsIn(source, rawDate)) flags.push('date_not_in_source');
        const day = dueDate.slice(0, 10);
        if (day < addDays(today, -60) || day > addDays(today, 540)) flags.push('out_of_range');
      }
    }
    // A week-only flag says "a date is filled in", so it only applies when one was.
    if (entry.week_only === true && dueDate) flags.push('week_only');
    if (entry.confidence === 'low') flags.push('low_confidence');
    // time_assumed alone is informational; everything else needs the student's eyes.
    const needsReview = flags.some((f) => f !== 'time_assumed');
    items.push({
      title: entry.title.trim().slice(0, 255),
      kind,
      due_date: dueDate,
      source_text: source,
      confidence: ['high', 'medium', 'low'].includes(entry.confidence) ? entry.confidence : 'low',
      flags,
      needs_review: needsReview,
    });
  }
  return items;
}

async function extractSyllabus(pdfBuffer, { apiKey, model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite', today }) {
  const raw = await callGemini(pdfBuffer, { apiKey, model, today });
  return validateItems(raw, { today });
}

module.exports = { extractSyllabus, validateItems, dateAppearsIn, buildPrompt, callGemini, KINDS };
