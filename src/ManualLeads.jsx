import { useState, useEffect, useCallback } from 'react';

// Posts that fit but carry no email (not even on the company website). Reach out by hand: a DM, a comment or a contact form.
// Needs the Access Key from Auto Hunter.
const readKey = () => {
  try {
    return (localStorage.getItem('jobhunting_key') || '').trim();
  } catch {
    return '';
  }
};

export default function ManualLeads({ apiBaseUrl }) {
  const [leads, setLeads] = useState(null);
  const [error, setError] = useState('');

  const call = useCallback(
    async (path, body) => {
      const key = readKey();
      if (!key) throw new Error('Enter the Access Key in Auto Hunter (Step 2) to see this list.');
      const res = await fetch(`${apiBaseUrl}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'X-API-Key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) throw new Error('Wrong access key.');
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      return res.json();
    },
    [apiBaseUrl]
  );

  const load = useCallback(async () => {
    try {
      setLeads((await call('/api/leads/manual')).leads);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }, [call]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const done = async (url) => {
    try {
      await call('/api/leads/manual/done', { url });
      await load();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="card">
      <h2 className="card-title">🤝 Reach out by hand</h2>
      <p className="card-sub">Good posts with no email, even on the company website. Open one, send a DM or a comment, then press Done.</p>
      {error && <p className="tailor-error">⚠️ {error}</p>}
      {leads && leads.length === 0 && <p className="card-sub">Nothing here yet.</p>}
      <ul className="ml-list">
        {(leads || []).slice(0, 50).map((m) => (
          <li key={m.url}>
            <div className="ml-main">
              <b>{m.title || m.url}</b>
              <span className="ml-sub">{m.source}</span>
            </div>
            <div className="ml-actions">
              <a className="btn btn-secondary" href={m.url} target="_blank" rel="noopener noreferrer">
                Open ↗
              </a>
              <button type="button" className="btn btn-secondary" onClick={() => done(m.url)}>
                ✓ Done
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
