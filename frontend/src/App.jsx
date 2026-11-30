import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function App() {
  const [health, setHealth] = useState('checking...');

  useEffect(() => {
    api('/health')
      .then((h) => setHealth(`API ${h.status}, database ${h.db}`))
      .catch(() => setHealth('API unreachable'));
  }, []);

  return (
    <div className="shell">
      <header className="topbar">
        <h1>CampusSync</h1>
        <span className="muted">{health}</span>
      </header>
      <main className="content">
        <p>One daily dashboard for classes, assignments, and commitments.</p>
      </main>
    </div>
  );
}
