import { useEffect, useState } from 'react';
import { readItems, onChange } from './tracker.js';
import './home.css';

const WEEK = 7 * 86400000;
const read = (k) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};

// The first screen: what happened, what is left to set up and what to do today.
export default function Home({ apiBaseUrl, mode, active, onOpen }) {
  const owner = mode === 'owner';
  const [items, setItems] = useState(readItems);
  const [counts, setCounts] = useState(null);
  const [me, setMe] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => onChange(() => setItems(readItems())), []);

  useEffect(() => {
    if (!active) return undefined;
    let off = false;
    const load = () => {
      setNow(Date.now());
      const token = read('um_token');
      const req = owner
        ? fetch(`${apiBaseUrl}/api/mail/counts`).then((r) => r.json()).then((d) => !off && setCounts(d))
        : token
          ? fetch(`${apiBaseUrl}/api/user/me`, { headers: { 'X-User-Token': token } })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => !off && setMe(d))
          : Promise.resolve(!off && setMe(null));
      req.catch(() => {});
    };
    load();
    const t = setInterval(load, 30000);
    return () => {
      off = true;
      clearInterval(t);
    };
  }, [apiBaseUrl, owner, active]);

  const count = (stage) => items.filter((x) => x.stage === stage).length;
  const due = items.filter((x) => x.stage === 'applied' && now - Date.parse(x.at) >= WEEK);
  const saved = items.filter((x) => x.stage === 'saved');

  const numbers = owner
    ? [
        ['Sent today', counts?.sentToday],
        ['Waiting', counts?.queueLength],
        ['Sent in all', counts?.sentTotal],
        ['Emails found', counts?.leadsTotal],
      ]
    : [
        ['Sent today', me?.sentToday],
        ['Waiting', me?.waiting?.length],
        ['Sent in all', me?.sentTotal],
        ['Replies', me?.repliedTotal],
      ];

  const setup = owner
    ? [{ done: Boolean(read('jobhunting_key').trim()), text: 'Enter the Access Key', go: 'hunt' }]
    : [
        { done: Boolean(me), text: 'Connect your Gmail', go: 'send' },
        { done: Boolean(me?.hasResume), text: 'Upload your resume', go: 'send' },
        { done: Boolean(me?.subject && me?.body), text: 'Save your mail template', go: 'send' },
        { done: Boolean(me?.roles?.length), text: 'Choose the job roles you want', go: 'hunt' },
      ];
  const left = setup.filter((s) => !s.done);

  const today = [
    due.length && { text: `Follow up with ${due.length} ${due.length === 1 ? 'company' : 'companies'} you applied to a week ago`, go: 'tracker' },
    saved.length && { text: `Apply to ${saved.length} saved ${saved.length === 1 ? 'job' : 'jobs'}`, go: 'tracker' },
    { text: 'Apply on 5 remote or famous career pages', go: 'careers' },
    owner ? { text: 'Message a few posters who gave no email', go: 'reach' } : { text: 'Look through today’s job board openings', go: 'jobs' },
  ].filter(Boolean);

  return (
    <>
      <ul className="home-numbers">
        {numbers.map(([label, value]) => (
          <li key={label}>
            <b>{value ?? '–'}</b>
            <span>{label}</span>
          </li>
        ))}
      </ul>

      {left.length > 0 && (
        <div className="card">
          <h3 className="home-title">Finish setting up</h3>
          <ul className="home-list">
            {setup.map((s) => (
              <li key={s.text} className={s.done ? 'done' : ''}>
                <span aria-hidden="true">{s.done ? '✅' : '⬜'}</span>
                <span className="home-text">{s.text}</span>
                {!s.done && (
                  <button type="button" className="btn btn-secondary" onClick={() => onOpen(s.go)}>
                    Open
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="home-cols">
        <div className="card">
          <h3 className="home-title">Do today</h3>
          <ul className="home-list">
            {today.map((t) => (
              <li key={t.text}>
                <span aria-hidden="true">👉</span>
                <span className="home-text">{t.text}</span>
                <button type="button" className="btn btn-secondary" onClick={() => onOpen(t.go)}>
                  Go
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h3 className="home-title">My applications</h3>
          <ul className="home-stages">
            {['saved', 'applied', 'interview', 'offer'].map((s) => (
              <li key={s}>
                <b>{count(s)}</b>
                <span>{s[0].toUpperCase() + s.slice(1)}</span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-secondary" onClick={() => onOpen('tracker')}>
            Open the list
          </button>
        </div>
      </div>
    </>
  );
}
