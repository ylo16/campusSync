import { useEffect, useState } from 'react';
import { api, clearToken, getToken } from './api.js';
import AuthPage from './AuthPage.jsx';
import CoursesPage from './CoursesPage.jsx';
import EventsPage from './EventsPage.jsx';
import AssignmentsPage from './AssignmentsPage.jsx';
import DashboardPage from './DashboardPage.jsx';
import SettingsPage from './SettingsPage.jsx';
import PlannerPage from './PlannerPage.jsx';
import ImportPage from './ImportPage.jsx';

// Each feature adds its page here as it is built.
const TABS = [
  { id: 'dashboard', label: 'Dashboard', Component: DashboardPage },
  { id: 'planner', label: 'Study Plan', Component: PlannerPage },
  { id: 'import', label: 'Import Syllabus', Component: ImportPage },
  { id: 'assignments', label: 'Assignments', Component: AssignmentsPage },
  { id: 'courses', label: 'Courses', Component: CoursesPage },
  { id: 'events', label: 'Practices & Work', Component: EventsPage },
  { id: 'settings', label: 'Reminders', Component: SettingsPage },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(getToken()));
  const [tab, setTab] = useState(TABS.length ? TABS[0].id : 'home');

  // Restore the session from a saved token.
  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => clearToken())
      .finally(() => setChecking(false));
  }, []);

  function logout() {
    clearToken();
    setUser(null);
  }

  if (checking) return <div className="shell"><p className="muted">Loading...</p></div>;
  if (!user) return <div className="shell"><AuthPage onAuthed={setUser} /></div>;

  const Active = TABS.find((t) => t.id === tab);

  return (
    <div className="shell">
      <header className="topbar">
        <h1>CampusSync</h1>
        <span className="muted">
          {user.email}{' '}
          <button className="btn small" onClick={logout}>Log out</button>
        </span>
      </header>
      {TABS.length > 0 && (
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={t.id === tab ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      )}
      <main className="content">
        {Active ? <Active.Component /> : (
          <div className="card">
            <h2>Welcome to CampusSync</h2>
            <p className="muted">You are logged in. Your dashboard will appear here.</p>
          </div>
        )}
      </main>
    </div>
  );
}
