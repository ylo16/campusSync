import { useEffect, useState } from 'react';
import { api } from './api.js';
import DayPicker from './components/DayPicker.jsx';

const TYPES = ['practice', 'game', 'work', 'club'];
const EMPTY = {
  title: '', type: 'practice', repeat: 'weekly', days: [], event_date: '',
  start_time: '15:00', end_time: '17:00',
};

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/events').then(setEvents).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      await api(editingId ? `/events/${editingId}` : '/events', {
        method: editingId ? 'PUT' : 'POST',
        body: form,
      });
      setForm(EMPTY);
      setEditingId(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function edit(ev) {
    setEditingId(ev.id);
    setForm({
      title: ev.title, type: ev.type, repeat: ev.repeat, days: ev.days,
      event_date: ev.event_date || '', start_time: ev.start_time, end_time: ev.end_time,
    });
  }

  async function remove(id) {
    await api(`/events/${id}`, { method: 'DELETE' });
    if (editingId === id) { setEditingId(null); setForm(EMPTY); }
    load();
  }

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  return (
    <div className="card">
      <h2>Practices, games, shifts, and clubs</h2>
      <form className="grid" onSubmit={save}>
        <label>Title<input value={form.title} onChange={set('title')} required /></label>
        <label>
          Type
          <select value={form.type} onChange={set('type')}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label>
          Repeats
          <select value={form.repeat} onChange={set('repeat')}>
            <option value="weekly">Every week</option>
            <option value="once">One time</option>
          </select>
        </label>
        {form.repeat === 'once' && (
          <label>Date<input type="date" value={form.event_date} onChange={set('event_date')} required /></label>
        )}
        <label>Start<input type="time" value={form.start_time} onChange={set('start_time')} required /></label>
        <label>End<input type="time" value={form.end_time} onChange={set('end_time')} required /></label>
        {form.repeat === 'weekly' && (
          <div style={{ gridColumn: '1 / -1' }}>
            <span className="muted">Days</span>
            <DayPicker value={form.days} onChange={(days) => setForm({ ...form, days })} />
          </div>
        )}
        <div>
          <button className="btn primary" type="submit">{editingId ? 'Save changes' : 'Add event'}</button>{' '}
          {editingId && (
            <button className="btn" type="button" onClick={() => { setEditingId(null); setForm(EMPTY); }}>Cancel</button>
          )}
        </div>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      <ul className="list" style={{ marginTop: 16 }}>
        {events.length === 0 && <li className="empty">No events yet. Add practices, games, or shifts above.</li>}
        {events.map((ev) => (
          <li className="row" key={ev.id}>
            <span>
              <strong>{ev.title}</strong> <span className="badge">{ev.type}</span>
              <div className="muted">
                {ev.repeat === 'weekly' ? `Every ${ev.days.join(', ')}` : ev.event_date} · {ev.start_time} to {ev.end_time}
              </div>
            </span>
            <span className="actions">
              <button className="btn small" onClick={() => edit(ev)}>Edit</button>
              <button className="btn small danger" onClick={() => remove(ev.id)}>Delete</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
