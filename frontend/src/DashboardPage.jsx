import { useEffect, useState } from 'react';
import { api } from './api.js';

// Local "now" as YYYY-MM-DDTHH:MM (toISOString would shift it to UTC).
function localNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const KIND_LABEL = { class: 'Class', practice: 'Practice', game: 'Game', work: 'Work', club: 'Club' };

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  function load() {
    api(`/dashboard?now=${encodeURIComponent(localNow())}`).then(setData).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function complete(id) {
    await api(`/assignments/${id}/complete`, { method: 'PATCH', body: { completed: true } });
    load();
  }

  if (error) return <div className="error" role="alert">{error}</div>;
  if (!data) return <div className="card">Loading your day...</div>;

  return (
    <div>
      {data.reminders.length > 0 && (
        <div className="card reminder" role="status">
          <h2>Reminders</h2>
          <ul className="list">
            {data.reminders.map((r) => (
              <li className="row" key={r.id}>
                <span>
                  <strong>{r.title}</strong> {r.kind !== 'assignment' && <span className="badge">{r.kind}</span>}
                  <div className="muted">{r.course_name || 'No course'} · due {r.due_date.replace('T', ' ')}</div>
                </span>
                <button className="btn small" onClick={() => complete(r.id)}>Mark done</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h2>Today, {data.day} {data.date}</h2>
        {data.schedule.length === 0 ? (
          <p className="empty">Nothing scheduled today. Add classes and events from the other tabs.</p>
        ) : (
          <ul className="list">
            {data.schedule.map((s, i) => (
              <li className="row" key={i}>
                <span><strong>{s.title}</strong> <span className="badge">{KIND_LABEL[s.kind]}</span></span>
                <span className="muted">{s.start_time} – {s.end_time}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h2>Due in the next 7 days</h2>
        {data.overdue_count > 0 && (
          <div className="error">You have {data.overdue_count} overdue assignment{data.overdue_count > 1 ? 's' : ''}. Check the Assignments tab.</div>
        )}
        {data.upcoming.length === 0 ? (
          <p className="empty">Nothing due this week.</p>
        ) : (
          <ul className="list">
            {data.upcoming.map((a) => (
              <li className="row" key={a.id}>
                <span>
                  <strong>{a.title}</strong> <span className={`badge ${a.priority}`}>{a.priority}</span>
                  <div className="muted">
                    {a.course_name || 'No course'} · due {a.due_date.replace('T', ' ')}
                    {a.estimated_hours !== null ? ` · ~${a.estimated_hours}h` : ''}
                  </div>
                </span>
                <button className="btn small" onClick={() => complete(a.id)}>Mark done</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
