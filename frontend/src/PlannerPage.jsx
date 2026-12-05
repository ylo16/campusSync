import { useEffect, useState } from 'react';
import { api } from './api.js';

function localNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MESSAGES = {
  over: 'Crunch week: there is not enough free time to finish everything before the deadlines. Start earlier, trim the estimates, or talk to your professor.',
  heavy: 'Heavy week: most of your free time is already needed. Stick to the plan and avoid adding more.',
};

export default function PlannerPage() {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/planner?now=${encodeURIComponent(localNow())}`).then(setPlan).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="error" role="alert">{error}</div>;
  if (!plan) return <div className="card">Planning your week...</div>;

  const { crunch } = plan;
  return (
    <div>
      {crunch.level !== 'ok' && (
        <div className={`card crunch ${crunch.level}`} role="alert">
          <strong>{MESSAGES[crunch.level]}</strong>
          <div className="muted">
            About {crunch.needed_hours}h of work is due this week and you have about {crunch.available_hours}h of free time.
          </div>
          {crunch.shortfall.length > 0 && (
            <ul>
              {crunch.shortfall.map((s) => <li key={s.id}>{s.title}: about {s.missing_hours}h will not fit</li>)}
            </ul>
          )}
        </div>
      )}
      <div className="card">
        <h2>Your study plan for the next 7 days</h2>
        <p className="muted">Blocks are placed only in free time, around classes, practices, and shifts. Nearer deadlines come first. Add an estimated time to each assignment for a better plan.</p>
        {plan.days.map((d) => (
          <div key={d.date} style={{ marginBottom: 12 }}>
            <strong>{d.day} {d.date}</strong> <span className="muted">· {d.study_hours}h of study</span>
            {d.blocks.length === 0 ? (
              <div className="empty">No study blocks.</div>
            ) : (
              <ul className="list">
                {d.blocks.map((b, i) => (
                  <li className="row" key={i}>
                    <span>{b.title} {b.kind !== 'assignment' && <span className="badge">{b.kind}</span>}</span>
                    <span className="muted">{b.start} – {b.end}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
