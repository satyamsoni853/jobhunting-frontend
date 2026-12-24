import { useEffect, useState } from 'react';

// Which site the leads and mails came from (public counts only, no addresses)
const OLD_NAMES = { linkedin: 'LinkedIn', hackernews: 'Hacker News', other: 'Other sites' };

export default function SourceStats({ apiBaseUrl }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let off = false;
    const load = () =>
      fetch(`${apiBaseUrl}/api/mail/counts`)
        .then((r) => r.json())
        .then((d) => {
          const src = d.bySite || Object.fromEntries(Object.entries(d.sources || {}).map(([k, v]) => [OLD_NAMES[k] || k, v]));
          if (!off) setRows(Object.entries(src).sort((a, b) => b[1].sent - a[1].sent));
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => { off = true; clearInterval(t); };
  }, [apiBaseUrl]);

  if (!rows) return null;
  const total = (k) => rows.reduce((n, [, v]) => n + (v[k] || 0), 0);
  const line = (name, v) => (
    <tr key={name}><th scope="row">{name}</th><td>{v.leads}</td><td><b>{v.sent}</b></td><td>{v.queued}</td><td>{v.skipped}</td></tr>
  );
  return (
    <div className="card">
      <h2>📊 Mails by website</h2>
      <p className="card-sub">Where the emails were found, and how many of them got a mail.</p>
      <div className="source-wrap">
        <table className="source-table">
          <thead><tr><th scope="col">Website</th><th scope="col">Found</th><th scope="col">Mailed</th><th scope="col">Waiting</th><th scope="col">Skipped</th></tr></thead>
          <tbody>{rows.map(([name, v]) => line(name, v))}</tbody>
          <tfoot>{line('Total', { leads: total('leads'), sent: total('sent'), queued: total('queued'), skipped: total('skipped') })}</tfoot>
        </table>
      </div>
    </div>
  );
}
