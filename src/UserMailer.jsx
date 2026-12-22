import { useState, useEffect, useCallback } from 'react';
import { toast } from './toastBus.js';

// "Send from my Gmail": the visitor connects their own Gmail, uploads their own resume PDF, writes their own subject and
// mail text, pastes recipients, and the server sends from their Gmail (30-60 s apart, daily limit). The session token is
// kept only in this browser (localStorage).
const TOKEN_KEY = 'um_token';
// what is typed but not saved yet survives a reload (per Gmail address, this browser only)
const draftKey = (email) => `um_draft_${email}`;
const readDraft = (email) => {
  try {
    return JSON.parse(localStorage.getItem(draftKey(email)) || 'null');
  } catch {
    return null;
  }
};

export default function UserMailer({ apiBaseUrl }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [me, setMe] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [recipients, setRecipients] = useState('');
  const [busy, setBusy] = useState('');

  const call = useCallback(
    async (path, opts = {}) => {
      const res = await fetch(`${apiBaseUrl}${path}`, { ...opts, headers: { 'X-User-Token': token, ...(opts.headers || {}) } });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
        setMe(null);
      }
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      return data;
    },
    [apiBaseUrl, token]
  );

  const load = useCallback(async () => {
    try {
      const d = await call('/api/user/me');
      setMe(d);
      return d;
    } catch {
      return null;
    }
  }, [call]);

  // After Google sign-in the browser comes back with #um_claim=...: trade it for the session token
  useEffect(() => {
    const m = window.location.hash.match(/um_claim=([a-f0-9]+)/);
    if (!m) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    fetch(`${apiBaseUrl}/api/user/claim`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ claim: m[1] }) })
      .then((r) => r.json())
      .then((d) => {
        if (d.token) {
          localStorage.setItem(TOKEN_KEY, d.token);
          setToken(d.token);
          localStorage.setItem('appTab', 'user');
          toast('success', 'Gmail connected');
        } else toast('error', d.error || 'Could not connect');
      })
      .catch(() => toast('error', 'Could not reach the server'));
  }, [apiBaseUrl]);

  // tell the Auto Hunter (and through it the extension) that the user logged in or out
  useEffect(() => {
    window.dispatchEvent(new Event('um-token'));
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    let first = true;
    const run = async () => {
      const d = await load();
      if (d && first) {
        first = false;
        const draft = readDraft(d.email);
        setSubject(draft?.subject ?? d.subject);
        setBody(draft?.body ?? d.body);
      }
    };
    run();
    return undefined;
  }, [token, load]);

  // refresh often while mails are going out, slowly otherwise
  const sending = Boolean(me?.waiting?.length);
  useEffect(() => {
    if (!token) return undefined;
    const t = setInterval(load, sending ? 5000 : 20000);
    return () => clearInterval(t);
  }, [token, load, sending]);

  const email = me?.email;
  const dirty = Boolean(me) && (subject.trim() !== me.subject || body !== me.body);
  useEffect(() => {
    if (!email) return;
    try {
      if (dirty) localStorage.setItem(draftKey(email), JSON.stringify({ subject, body }));
      else localStorage.removeItem(draftKey(email));
    } catch {
      /* storage blocked */
    }
  }, [email, dirty, subject, body]);

  const wrap = (name, fn) => async () => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      toast('error', e.message);
    } finally {
      setBusy('');
    }
  };

  const connect = wrap('connect', async () => {
    const res = await fetch(`${apiBaseUrl}/api/user/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnTo: window.location.origin }) });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Could not start the Gmail login');
    window.location.assign(d.url);
  });

  const saveTemplate = wrap('template', async () => {
    setMe(await call('/api/user/template', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, body }) }));
    toast('success', 'Template saved');
  });

  const uploadResume = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast('error', 'Resume must be a PDF under 2 MB');
    await wrap('resume', async () => {
      setMe(await call('/api/user/resume', { method: 'PUT', headers: { 'Content-Type': 'application/pdf', 'X-Filename': encodeURIComponent(file.name) }, body: file }));
      toast('success', 'Resume uploaded');
    })();
  };

  const removeResume = wrap('resume', async () => setMe(await call('/api/user/resume', { method: 'DELETE' })));

  const send = wrap('send', async () => {
    if (!me?.subject || me.subject !== subject.trim() || me.body !== body) {
      setMe(await call('/api/user/template', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, body }) }));
    }
    const d = await call('/api/user/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipients }) });
    setMe(d);
    setRecipients('');
    toast(d.accepted ? 'success' : 'error', `${d.accepted} queued${d.skipped.length ? `, ${d.skipped.length} skipped (${d.skipped.slice(0, 3).map((s) => `${s.email}: ${s.reason}`).join('; ')}${d.skipped.length > 3 ? '...' : ''})` : ''}`);
  });

  const cancel = (email) => wrap('cancel', async () => setMe(await call('/api/user/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })))();

  const logout = wrap('logout', async () => {
    await call('/api/user/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setMe(null);
  });

  const deleteAccount = wrap('delete', async () => {
    if (!window.confirm('Delete your connection, resume, template and queue from this site and revoke Gmail access?')) return;
    await call('/api/user/account', { method: 'DELETE' });
    localStorage.removeItem(draftKey(me.email));
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setMe(null);
    toast('success', 'Deleted');
  });

  const box = { padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-terminal)', color: 'inherit', width: '100%', boxSizing: 'border-box', font: 'inherit' };

  return (
    <div className="card" id="my-gmail">
      <h2 style={{ marginTop: 0 }}>📧 Send from my Gmail</h2>

      {!token || !me ? (
        <>
          <p style={{ opacity: 0.75, fontSize: '13px', marginTop: 0 }}>
            Connect your own Gmail, upload your resume, write your subject and mail, paste emails, and the mails go out from <b>your</b> address. Only the
            permission to send mail is asked, your inbox is never read.
          </p>
          <button type="button" className="btn" onClick={connect} disabled={busy === 'connect'}>
            {busy === 'connect' ? 'Opening Google...' : token ? 'Loading...' : 'Connect my Gmail'}
          </button>
          <div style={{ marginTop: '16px', opacity: 0.6, fontSize: '13px', lineHeight: 1.7 }}>
            <div>After connecting you can:</div>
            <div>1. 📎 Upload your own resume (PDF)</div>
            <div>2. ✍️ Write your own mail template (subject and text)</div>
            <div>3. 📨 Paste recipients and send from your Gmail</div>
          </div>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px' }}>
            <span style={{ fontSize: '13px' }}>
              ✅ Connected as <b>{me.email}</b>
            </span>
            <span style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" style={{ fontSize: '12px' }} onClick={logout}>Log out</button>
              <button type="button" className="btn btn-secondary" style={{ fontSize: '12px' }} onClick={deleteAccount}>Delete my data</button>
            </span>
          </div>

          <div className="status-grid" style={{ marginBottom: '8px', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
            <div><b>{me.waiting.length}</b><span>In queue</span></div>
            <div><b>{me.sentToday}{me.dailyLimit ? `/${me.dailyLimit}` : ""}</b><span>Sent today</span></div>
            <div><b>{me.sentTotal ?? 0}</b><span>Sent total</span></div>
            <div><b>{me.failedTotal ?? 0}</b><span>Failed</span></div>
          </div>
          <p style={{ fontSize: '12px', opacity: 0.75, margin: '0 0 14px' }}>
            {!me.waiting.length
              ? 'Nothing is waiting to be sent.'
              : me.dailyLimit && me.sentToday >= me.dailyLimit
                ? `Today's limit is reached, the ${me.waiting.length} waiting mail(s) go tomorrow.`
                : `Sending: ${me.waiting.length} left, one every 30-60 seconds. You can close this page.`}
          </p>

          <h3 style={{ fontSize: '14px', margin: '0 0 6px' }}>1. Resume (PDF, max 2 MB)</h3>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '14px' }}>
            <input type="file" accept="application/pdf" onChange={uploadResume} aria-label="Upload resume PDF" />
            {me.hasResume && (
              <span style={{ fontSize: '12px' }}>
                ✅ Saved: <b>{me.resumeName}</b> (choose a file only to replace it){' '}
                <button type="button" className="btn btn-secondary" style={{ fontSize: '11px' }} onClick={removeResume}>Remove</button>
              </span>
            )}
            {!me.hasResume && <span style={{ fontSize: '12px', opacity: 0.7 }}>No resume: mails go without attachment.</span>}
          </div>

          <h3 style={{ fontSize: '14px', margin: '0 0 6px' }}>2. Your mail</h3>
          <input style={{ ...box, marginBottom: '8px' }} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="Subject" aria-label="Subject" />
          <textarea style={{ ...box, minHeight: '150px', marginBottom: '4px' }} value={body} onChange={(e) => setBody(e.target.value)} maxLength={8000} placeholder={'Hi {{company}} team,\n\nWrite your mail here...'} aria-label="Mail text" />
          <div style={{ fontSize: '11px', opacity: 0.65, marginBottom: '8px' }}>
            You can use <code>{'{{company}}'}</code> (from the email domain) and <code>{'{{email}}'}</code>. This same text goes to everyone.
          </div>
          <button type="button" className="btn btn-secondary" onClick={saveTemplate} disabled={busy === 'template' || !subject.trim() || !body.trim()}>Save template</button>
          <span style={{ fontSize: '12px', marginLeft: '10px', opacity: 0.8 }} role="status">
            {!dirty ? (me.subject ? '✅ Subject and mail are saved' : '') : '⚠️ Not saved yet: press Save template'}
          </span>

          <h3 style={{ fontSize: '14px', margin: '18px 0 6px' }}>3. Recipients</h3>
          <textarea style={{ ...box, minHeight: '90px', marginBottom: '8px' }} value={recipients} onChange={(e) => setRecipients(e.target.value)} placeholder="Paste emails, one per line or anywhere in text" aria-label="Recipients" />
          <button type="button" className="btn" onClick={send} disabled={busy === 'send' || !recipients.trim() || !subject.trim() || !body.trim()}>
            {busy === 'send' ? 'Checking...' : 'Send to all'}
          </button>
          <div style={{ fontSize: '11px', opacity: 0.65, marginTop: '6px' }}>
            Mails go one by one, 30-60 seconds apart, no daily limit. Addresses that were mailed in the last 7 days are skipped.
          </div>

          {me.waiting.length > 0 && (
            <div style={{ marginTop: '14px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                Waiting ({me.waiting.length})
                <button type="button" className="btn btn-secondary" style={{ fontSize: '11px' }} onClick={() => cancel('')}>Cancel all</button>
              </div>
              <div style={{ maxHeight: '160px', overflowY: 'auto', fontSize: '12px' }}>
                {me.waiting.map((e) => (
                  <div key={e} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                    <span>{e}</span>
                    <button type="button" className="btn btn-secondary" style={{ fontSize: '11px' }} onClick={() => cancel(e)}>Cancel</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {me.history.length > 0 && (
            <div style={{ marginTop: '14px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>Recent</div>
              <div style={{ maxHeight: '160px', overflowY: 'auto', fontSize: '12px' }}>
                {me.history.map((h) => (
                  <div key={`${h.email}${h.at}`} style={{ padding: '2px 0' }}>
                    {h.status === 'sent' ? '✅' : '❌'} {h.email} <span style={{ opacity: 0.6 }}>{new Date(h.at).toLocaleString()}{h.error ? ` • ${h.error}` : ''}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
