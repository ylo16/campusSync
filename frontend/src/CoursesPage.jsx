import { useEffect, useState } from 'react';
import { api } from './api.js';
import DayPicker from './components/DayPicker.jsx';

const EMPTY = { name: '', instructor: '', days: [], start_time: '09:00', end_time: '10:00' };

export default function CoursesPage() {
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/courses').then(setCourses).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      await api(editingId ? `/courses/${editingId}` : '/courses', {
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

  function edit(course) {
    setEditingId(course.id);
    setForm({
      name: course.name,
      instructor: course.instructor || '',
      days: course.days,
      start_time: course.start_time,
      end_time: course.end_time,
    });
  }

  async function remove(id) {
    await api(`/courses/${id}`, { method: 'DELETE' });
    if (editingId === id) { setEditingId(null); setForm(EMPTY); }
    load();
  }

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  return (
    <div className="card">
      <h2>My courses</h2>
      <form className="grid" onSubmit={save}>
        <label>Course name<input value={form.name} onChange={set('name')} required /></label>
        <label>Instructor<input value={form.instructor} onChange={set('instructor')} /></label>
        <label>Start<input type="time" value={form.start_time} onChange={set('start_time')} required /></label>
        <label>End<input type="time" value={form.end_time} onChange={set('end_time')} required /></label>
        <div style={{ gridColumn: '1 / -1' }}>
          <span className="muted">Meeting days</span>
          <DayPicker value={form.days} onChange={(days) => setForm({ ...form, days })} />
        </div>
        <div>
          <button className="btn primary" type="submit">{editingId ? 'Save changes' : 'Add course'}</button>{' '}
          {editingId && (
            <button className="btn" type="button" onClick={() => { setEditingId(null); setForm(EMPTY); }}>Cancel</button>
          )}
        </div>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      <ul className="list" style={{ marginTop: 16 }}>
        {courses.length === 0 && <li className="empty">No courses yet. Add your first one above.</li>}
        {courses.map((c) => (
          <li className="row" key={c.id}>
            <span>
              <strong>{c.name}</strong>{c.instructor ? ` with ${c.instructor}` : ''}
              <div className="muted">{c.days.join(', ')} · {c.start_time} to {c.end_time}</div>
            </span>
            <span className="actions">
              <button className="btn small" onClick={() => edit(c)}>Edit</button>
              <button className="btn small danger" onClick={() => remove(c.id)}>Delete</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
