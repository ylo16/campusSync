import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function SettingsPage() {
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { api('/settings').then(setForm).catch((e) => setError(e.message)); }, []);

  async function save(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const saved = await api('/settings', {
        method: 'PUT',
        body: {
          reminders_enabled: form.reminders_enabled,
          reminder_hours: Number(form.reminder_hours),
          exam_reminder_hours: Number(form.exam_reminder_hours),
        },
      });
      setForm(saved);
      setMessage('Reminder settings saved.');
    } catch (err) {
      setError(err.message);
    }
  }

  if (!form) return <div className="card">{error || 'Loading...'}</div>;

  return (
    <div className="card">
      <h2>Reminders</h2>
      <p className="muted">Reminders appear at the top of your dashboard when something is due within the time you choose.</p>
      <form className="grid" onSubmit={save}>
        <label>
          <input
            type="checkbox"
            checked={form.reminders_enabled}
            onChange={(e) => setForm({ ...form, reminders_enabled: e.target.checked })}
          />{' '}
          Show reminders
        </label>
        <label>
          Assignments and quizzes: hours ahead
          <input type="number" min="1" max="720" value={form.reminder_hours}
            onChange={(e) => setForm({ ...form, reminder_hours: e.target.value })} />
        </label>
        <label>
          Exams: hours ahead
          <input type="number" min="1" max="720" value={form.exam_reminder_hours}
            onChange={(e) => setForm({ ...form, exam_reminder_hours: e.target.value })} />
        </label>
        <div><button className="btn primary" type="submit">Save</button></div>
      </form>
      {message && <p>{message}</p>}
      {error && <div className="error" role="alert">{error}</div>}
    </div>
  );
}
