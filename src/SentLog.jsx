// Every mail of the user: to whom, from which website, when, what happened, and the text that was sent
const status = (h) => (h.status !== 'sent' ? '❌ Failed' : h.replied ? '💬 Replied' : h.bounced ? '↩️ Bounced' : '✅ Sent');

function download(history) {
  const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['To', 'Website', 'Subject', 'Date', 'Status', 'Written by'], ...history.map((h) => [h.email, h.site || '', h.subject || '', h.at, status(h), h.ai ? 'AI' : 'Template'])];
  const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'my-mails.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function SentLog({ history }) {
  if (!history.length) return null;
  return (
    <div style={{ marginTop: '18px' }}>
      <div className="ml-bar">
        <b>Sent mails</b>
        <button type="button" className="btn btn-secondary" style={{ fontSize: '12px' }} onClick={() => download(history)}>⬇ CSV</button>
      </div>
      <ul className="ml-list">
        {history.map((h) => (
          <li key={`${h.email}${h.at}`}>
            <div className="ml-main">
              <b>{h.email}{h.kind === 'followup' ? ' (follow-up)' : ''}</b>
              <span className="ml-sub">{[status(h), h.site, h.subject, new Date(h.at).toLocaleString(), h.error].filter(Boolean).join(' · ')}</span>
              {h.body && <details className="mail-view"><summary>{h.ai ? 'View mail (written by AI)' : 'View mail'}</summary><pre className="mail-text">{h.body}</pre></details>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
