import { useState, useEffect, useCallback } from 'react';

// Live view of the server's mailer: counts, settings and the last results. Needs the Access Key from Auto Hunter.

export default function MailerStatus({ apiBaseUrl }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    let key = '';
    try {
      key = (localStorage.getItem('jobhunting_key') || '').trim();
    } catch {
      /* storage blocked */
    }
    if (!key) {
      setError('Enter the Access Key in Auto Hunter (Step 2) to see the mailer status.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/auto-status`, { headers: { 'X-API-Key': key } });
      if (res.status === 401) throw new Error('Wrong access key.');
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      setData(await res.json());
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, [apiBaseUrl]);

  useEffect(() => {
    const first = setTimeout(load, 0); // not synchronously, the effect itself must not set state
    const t = setInterval(load, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const sendWaiting = async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/api/mail/sendnow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': (localStorage.getItem('jobhunting_key') || '').trim() },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const s = data?.stats;

  return (
    <div className="card" id="status">
      <div className="card-head">
        <div>
          <h2>📬 Mailer Status</h2>
          <p className="card-sub" style={{ margin: 0 }}>The numbers. The full list is in Mail list below.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={load} disabled={busy}>
          {busy ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      {error && <p className="tailor-error">⚠️ {error}</p>}

      {data && (
        <>
          {data.settings.enabled === false && <div className="dry-banner">⏸ Auto-send is OFF on the server (AUTO_SEND_ENABLED=false), so nothing is queued. Set it to true in Render env.</div>}
          {data.settings.dryRun && <div className="dry-banner">🧪 Dry run is ON: mails are built and logged, nothing is really sent.</div>}

          {data.bounce?.paused && (
            <div className="dry-banner">
              ⏸ Sending is paused: {data.bounce.bounced} of {data.bounce.contacted} mails of the last 3 days bounced ({Math.round(data.bounce.rate * 100)}%). It resumes when the rate is under {Math.round(data.bounce.limit * 100)}%.
            </div>
          )}

          {data.waitingForOfficeHours > 0 && (
            <div className="dry-banner">
              🕘 {data.waitingForOfficeHours} of {data.queueLength} queued mail(s) wait for the recruiter's office hours (Mon-Fri, 9 to 6 their time).{' '}
              <button type="button" className="btn btn-secondary" onClick={sendWaiting}>Send them now</button>
            </div>
          )}

          {data.today && (
            <div className="status-recent">
              <b>Last 24 hours</b>
              <ul>
                <li>
                  <span>New leads: {data.today.newLeads}</span>
                  <span className="sr-sub">{Object.entries(data.today.newBySource || {}).map(([k, v]) => `${k} ${v}`).join(' · ') || 'none yet'}</span>
                </li>
                <li>
                  <span>Sent today: {data.today.sent} · Skipped: {data.today.skipped} · Waiting: {data.today.waiting}</span>
                  <span className="sr-sub">Replies in 24 h: {data.today.replied} · Replies total: {data.today.repliedTotal} · Bounced total: {data.today.bouncedTotal}</span>
                </li>
              </ul>
            </div>
          )}

          {data.performance && Object.keys(data.performance.bySource).length > 0 && (
            <div className="status-recent">
              <b>Replies by source and pitch version</b>
              <ul>
                {Object.entries(data.performance.bySource).map(([k, v]) => (
                  <li key={k}>
                    <span>{k}</span>
                    <span className="sr-sub">sent {v.sent} · replied {v.replied} · bounced {v.bounced}</span>
                  </li>
                ))}
                {Object.entries(data.performance.byVariant).map(([k, v]) => (
                  <li key={`v-${k}`}>
                    <span>Pitch version {k}</span>
                    <span className="sr-sub">sent {v.sent} · replied {v.replied} · bounced {v.bounced}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="status-grid">
            <div><b>{s.contacted}</b><span>Contacted</span></div>
            <div><b>{s.replied}</b><span>Replied</span></div>
            <div><b>{s.bounced + s.invalid}</b><span>Bounced / invalid</span></div>
            <div><b>{s.followUpsSent}</b><span>Follow-ups</span></div>
            <div><b>{data.queueLength}</b><span>In queue</span></div>
            <div><b>{data.sentToday}/{data.dailyLimit}</b><span>Sent today</span></div>
          </div>

          {(() => {
            const last = (data.recent || []).filter((h) => ['success', 'failed', 'dry-run'].includes(h.status)).slice(0, 6);
            if (!last.length) return null;
            return (
              <div className="status-recent">
                <b>Last mails</b>
                <ul>
                  {last.map((h, i) => (
                    <li key={`${h.email}-${h.at}-${i}`} className={h.status === 'failed' ? 'bad' : ''}>
                      <span>{new Date(h.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span>{h.status === 'failed' ? '❌' : '✅'} {h.email}{h.company ? ` (${h.company})` : ''}</span>
                      <span className="sr-sub">{h.status === 'failed' ? h.error : h.subject}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

          <p className="status-settings">
            Sending via: {data.settings.sendVia || 'SMTP'} · Follow-ups: {data.settings.followUps} · Business-hours sending: {data.settings.tzAware ? 'on' : 'off'} · Minimum fit:{' '}
            {Math.round(data.settings.minFit * 100)}% · Storage:{' '}
            {data.settings.storage === 'database' ? 'database (kept across restarts)' : 'files (lost when the free server restarts)'}
          </p>
        </>
      )}
    </div>
  );
}
