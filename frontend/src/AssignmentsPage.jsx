import { useEffect, useState } from 'react';
import { api } from './api.js';

const EMPTY = { title: '', course_id: '', due_date: '', priority: 'medium', kind: 'assignment', estimated_hours: '' };

export default function AssignmentsPage() {
  const [items, setItems] = useState([]);
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [filterCourse, setFilterCourse] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [error, setError] = useState('');

  function load() {
    const params = new URLSearchParams();
    if (filterCourse) params.set('course_id', filterCourse);
    if (filterStatus) params.set('status', filterStatus);
    api(`/assignments?${params}`).then(setItems).catch((e) => setError(e.message));
  }
  useEffect(() => { api('/courses').then(setCourses).catch(() => {}); }, []);
  useEffect(load, [filterCourse, filterStatus]);

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      await api(editingId ? `/assignments/${editingId}` : '/assignments', {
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

  function edit(item) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      course_id: item.course_id || '',
      due_date: item.due_date,
      priority: item.priority,
      kind: item.kind,
      estimated_hours: item.estimated_hours ?? '',
    });
  }

  async function toggle(item) {
    await api(`/assignments/${item.id}/complete`, { method: 'PATCH', body: { completed: !item.completed } });
    load();
  }

  async function remove(id) {
    await api(`/assignments/${id}`, { method: 'DELETE' });
    if (editingId === id) { setEditingId(null); setForm(EMPTY); }
    load();
  }

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  return (
    <div className="card">
      <h2>Assignments</h2>
      <form className="grid" onSubmit={save}>
        <label>Title<input value={form.title} onChange={set('title')} required /></label>
        <label>
          Course
          <select value={form.course_id} onChange={set('course_id')}>
            <option value="">No course</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>Due<input type="datetime-local" value={form.due_date} onChange={set('due_date')} required /></label>
        <label>
          Priority
          <select value={form.priority} onChange={set('priority')}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label>
          Type
          <select value={form.kind} onChange={set('kind')}>
            <option value="assignment">Assignment</option>
            <option value="exam">Exam</option>
            <option value="quiz">Quiz</option>
            <option value="project">Project</option>
          </select>
        </label>
        <label>
          Est. hours
          <input type="number" min="0" max="99.9" step="0.5" value={form.estimated_hours} onChange={set('estimated_hours')} />
        </label>
        <div>
          <button className="btn primary" type="submit">{editingId ? 'Save changes' : 'Add assignment'}</button>{' '}
          {editingId && (
            <button className="btn" type="button" onClick={() => { setEditingId(null); setForm(EMPTY); }}>Cancel</button>
          )}
        </div>
      </form>
      {error && <div className="error" role="alert">{error}</div>}

      <div className="grid" style={{ marginTop: 16 }}>
        <label>
          Filter by course
          <select value={filterCourse} onChange={(e) => setFilterCourse(e.target.value)}>
            <option value="">All courses</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>
          Filter by status
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All</option>
            <option value="incomplete">To do</option>
            <option value="complete">Done</option>
          </select>
        </label>
      </div>

      <ul className="list" style={{ marginTop: 16 }}>
        {items.length === 0 && <li className="empty">Nothing here yet. Add an assignment above.</li>}
        {items.map((a) => (
          <li className={`row ${a.completed ? 'done' : ''}`} key={a.id}>
            <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={a.completed}
                onChange={() => toggle(a)}
                aria-label={`Mark ${a.title} ${a.completed ? 'incomplete' : 'complete'}`}
              />
              <span>
                <strong className="title">{a.title}</strong>{' '}
                <span className={`badge ${a.priority}`}>{a.priority}</span>{' '}
                {a.kind !== 'assignment' && <span className="badge">{a.kind}</span>}
                <div className="muted">
                  {a.course_name || 'No course'} · due {a.due_date.replace('T', ' ')}
                  {a.estimated_hours !== null ? ` · ~${a.estimated_hours}h` : ''}
                </div>
              </span>
            </span>
            <span className="actions">
              <button className="btn small" onClick={() => edit(a)}>Edit</button>
              <button className="btn small danger" onClick={() => remove(a.id)}>Delete</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
