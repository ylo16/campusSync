import { useState } from 'react';
import { api, setToken } from './api.js';

export default function AuthPage({ onAuthed }) {
  // Reset links look like /?reset=TOKEN; the token is kept in state and removed from the address bar.
  const resetToken = new URLSearchParams(window.location.search).get('reset') || '';
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login');
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const res = await api('/auth/forgot', { method: 'POST', body: { email } });
        setNotice(res.message);
        return;
      }
      if (mode === 'reset') {
        const res = await api('/auth/reset', { method: 'POST', body: { token: resetToken, password } });
        window.history.replaceState({}, '', window.location.pathname);
        setPassword('');
        setMode('login');
        setNotice(res.message);
        return;
      }
      const data = await api(`/auth/${mode === 'login' ? 'login' : 'register'}`, {
        method: 'POST',
        body: { email, password },
      });
      setToken(data.token);
      onAuthed(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card auth">
      <h2>
        {{ login: 'Log in to CampusSync', register: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[mode]}
      </h2>
      <p className="muted">
        {{
          login: 'See what you need to do today and this week.',
          register: 'Save your courses and deadlines across devices.',
          forgot: 'Enter your email and we will send you a link to choose a new password.',
          reset: 'Pick a new password with at least 8 characters.',
        }[mode]}
      </p>
      {notice && <div className="notice" role="status">{notice}</div>}
      <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
        {mode !== 'reset' && (
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        )}
        {mode !== 'forgot' && (
        <label>
          {mode === 'reset' ? 'New password (8+ characters)' : 'Password (8+ characters)'}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy} type="submit">
          {busy ? 'Please wait...' : { login: 'Log in', register: 'Sign up', forgot: 'Send reset link', reset: 'Save new password' }[mode]}
        </button>
      </form>
      {mode === 'login' && (
        <p className="muted">
          <button type="button" className="btn small" onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}>
            Forgot your password?
          </button>
        </p>
      )}
      <p className="muted">
        {mode === 'register' ? 'Already have an account? ' : mode === 'login' ? 'New here? ' : 'Back to '}
        <button
          type="button"
          className="btn small"
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); }}
        >
          {mode === 'login' ? 'Create an account' : 'Log in'}
        </button>
      </p>
    </div>
  );
}
