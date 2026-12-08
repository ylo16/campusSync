import { useEffect, useState } from 'react';
import { api } from './api.js';

function localNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const FLAG_TEXT = {
  week_only: 'The syllabus gives a week or a pair of class days, not one exact day. A date is filled in; set the real day.',
  missing_date: 'No clear date in the syllabus. Enter one if you know it.',
  invalid_date: 'The date was not a real calendar date.',
  date_not_in_source: 'This date does not appear in the quoted text. Check it against your syllabus.',
  missing_source: 'No source text was provided for this item.',
  low_confidence: 'The AI is not sure about this one.',
  out_of_range: 'This date is far from today. Check the year.',
  time_assumed: 'No time was given, so 11:59 PM is assumed.',
};

export default function ImportPage() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [file, setFile] = useState(null);
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => { api('/courses').then(setCourses).catch(() => {}); }, []);

  async function analyze(e) {
    e.preventDefault();
    setError('');
    setDone('');
    if (!file) return setError('Choose a PDF file first.');
    if (file.size > 10 * 1024 * 1024) return setError('That file is larger than 10 MB.');
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('now', localNow());
      const result = await api('/import/syllabus', { method: 'POST', body: form });
      setItems(result.items.map((it) => ({ ...it, include: true, reviewed: !it.needs_review })));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
    return null;
  }

  const update = (index, patch) => setItems(items.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  const chosen = items ? items.filter((it) => it.include) : [];
  const blocked = chosen.some((it) => !it.due_date || (it.needs_review && !it.reviewed));

  async function confirm() {
    setError('');
    setBusy(true);
    try {
      const payload = chosen.map((it) => ({
        title: it.title, kind: it.kind, due_date: it.due_date, needs_review: it.needs_review, reviewed: it.reviewed,
      }));
      const result = await api('/import/confirm', { method: 'POST', body: { course_id: courseId || null, items: payload } });
      setDone(`Imported ${result.imported} item${result.imported === 1 ? '' : 's'}. Find them on the Assignments tab.`);
      setItems(null);
      setFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h2>Import from syllabus</h2>
      <p className="muted">
        Upload a syllabus PDF and AI will find the assignments, quizzes, and exams. Nothing is saved until you review
        the list and confirm. Items the AI is unsure about are highlighted, and you must check them first.
      </p>

      {!items && (
        <form className="grid" onSubmit={analyze}>
          <label>
            Syllabus (PDF, up to 10 MB)
            <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
          <label>
            Add to course
            <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">No course</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <div><button className="btn primary" type="submit" disabled={busy}>{busy ? 'Reading syllabus...' : 'Find deadlines'}</button></div>
        </form>
      )}

      {error && <div className="error" role="alert">{error}</div>}
      {done && <p role="status"><strong>{done}</strong></p>}

      {items && (
        <div>
          {items.length === 0 && <p className="empty">The AI did not find any deadlines in that file. You can add them by hand on the Assignments tab.</p>}
          {items.length > 0 && (
            <p>
              Found {items.length} item{items.length === 1 ? '' : 's'}.{' '}
              {items.filter((i) => i.needs_review).length} need{items.filter((i) => i.needs_review).length === 1 ? 's' : ''} your check.
            </p>
          )}
          <ul className="list">
            {items.map((it, i) => (
              <li key={i} className={`import-row ${it.needs_review ? 'flagged' : ''}`}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input type="checkbox" checked={it.include} onChange={(e) => update(i, { include: e.target.checked })} aria-label={`Include ${it.title}`} />
                  <input value={it.title} onChange={(e) => update(i, { title: e.target.value })} aria-label="Title" style={{ flex: 1, minWidth: 160 }} />
                  <select value={it.kind} onChange={(e) => update(i, { kind: e.target.value })} aria-label="Type">
                    <option value="assignment">Assignment</option>
                    <option value="exam">Exam</option>
                    <option value="quiz">Quiz</option>
                    <option value="project">Project</option>
                  </select>
                  <input type="datetime-local" value={it.due_date} onChange={(e) => update(i, { due_date: e.target.value })} aria-label="Due date" />
                </div>
                {it.source_text && <blockquote className="muted">From your syllabus: "{it.source_text}"</blockquote>}
                {it.flags.filter((f) => f !== 'time_assumed').map((f) => <div key={f} className="flag">⚠ {FLAG_TEXT[f]}</div>)}
                {it.flags.includes('time_assumed') && <div className="muted">{FLAG_TEXT.time_assumed}</div>}
                {it.needs_review && it.include && (
                  <label className="flag-check">
                    <input type="checkbox" checked={it.reviewed} onChange={(e) => update(i, { reviewed: e.target.checked })} /> I checked this against my syllabus
                  </label>
                )}
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 12 }}>
            <button className="btn primary" onClick={confirm} disabled={busy || chosen.length === 0 || blocked}>
              Save {chosen.length} item{chosen.length === 1 ? '' : 's'}
            </button>{' '}
            <button className="btn" onClick={() => { setItems(null); setFile(null); }}>Start over</button>
            {blocked && <div className="muted">Every selected item needs a date, and flagged items need to be checked.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
