import { useEffect, useRef, useState } from 'react';
import { STAGES, readItems, saveItem, updateItem, removeItem, onChange } from './tracker';
import './tracker.css';

const LABEL = { saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected' };
const DAY = 24 * 60 * 60 * 1000;
const FOLLOWUP_DAYS = 7;

const load = () => readItems().filter((x) => x && typeof x.url === 'string');
const stageOf = (item) => (STAGES.includes(item.stage) ? item.stage : 'saved');
const isWebLink = (url) => /^https?:\/\//i.test(url);
const nameOf = (item) => [item.title, item.company].filter(Boolean).join(' at ') || 'this job';

function formatDate(at) {
  const d = new Date(at || NaN);
  return Number.isNaN(d.getTime()) ? 'unknown' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// "company.com/jobs" becomes https://company.com/jobs; returns null when it is not a web link
function cleanLink(text) {
  const value = text.trim();
  if (!value) return '';
  const full = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  if (/\s/.test(value) || (full !== value && /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(value))) return null;
  try {
    return new URL(full).hostname.includes('.') ? full : null;
  } catch {
    return null;
  }
}

// a cell that starts like a formula gets a leading quote, so spreadsheets show it as plain text
function csvCell(value) {
  let text = String(value ?? '');
  if (/^(\s*[=+\-@＝＋－＠]|[\t\r\n])/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv(items) {
  const rows = [['Company', 'Job title', 'Link', 'Stage', 'Note', 'Last change']];
  items.forEach((x) => rows.push([x.company, x.title, isWebLink(x.url) ? x.url : '', LABEL[stageOf(x)], x.note, x.at]));
  const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = 'my-applications.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export default function Tracker() {
  const [items, setItems] = useState(load);
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState('');
  const [confirming, setConfirming] = useState('');
  const [form, setForm] = useState({ company: '', title: '', link: '' });
  const [message, setMessage] = useState({ text: '', bad: false });
  const listRef = useRef(null);

  useEffect(() => {
    const refresh = () => {
      setItems(load());
      setNow(Date.now());
    };
    const stop = onChange(refresh);
    // the page can stay open for days: refresh the "follow up?" markers when the person comes back
    window.addEventListener('focus', refresh);
    return () => {
      stop();
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const say = (text, bad = false) => setMessage({ text, bad });

  // the browser can refuse to store (storage full or blocked)
  const attempt = (action, done) => {
    try {
      action();
      say(done);
      return true;
    } catch {
      say('Could not save. Your browser storage may be full or blocked.', true);
      return false;
    }
  };

  const add = (e) => {
    e.preventDefault();
    const company = form.company.trim();
    const title = form.title.trim();
    const url = cleanLink(form.link);
    if (!company && !title) return say('Please write a company or a job title.', true);
    if (url === null) return say('That link does not look right. Use a web address, or leave it empty.', true);
    if (url && items.some((x) => x.url === url)) return say('This link is already in your list.', true);
    // the link identifies an item; without a link we make our own id
    const id = url || `manual:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (attempt(() => saveItem({ url: id, company, title }), `Added ${nameOf({ company, title })}.`)) {
      setForm({ company: '', title: '', link: '' });
      setFilter('');
    }
  };

  const remove = (item) => {
    if (confirming !== item.url) {
      setConfirming(item.url);
      say(`Press "Confirm remove" to delete ${nameOf(item)}.`);
      return;
    }
    setConfirming('');
    if (attempt(() => removeItem(item.url), `Removed ${nameOf(item)}.`)) listRef.current?.focus();
  };

  const saveNote = (item, value) => {
    const note = value.trim();
    if (note !== (item.note || '')) attempt(() => updateItem(item.url, { note }), 'Note saved.');
  };

  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });

  const counts = Object.fromEntries(STAGES.map((s) => [s, items.filter((x) => stageOf(x) === s).length]));
  const shown = filter ? items.filter((x) => stageOf(x) === filter) : items;

  return (
    <div className="tracker">
      <section className="card" aria-labelledby="trk-list-title">
        <div className="card-head">
          <div>
            <h2 id="trk-list-title">Your list</h2>
            <p className="card-sub trk-flush">Your list stays in this browser only. Clearing browser data deletes it, so download a copy now and then.</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => downloadCsv(items)} disabled={!items.length}>Download CSV</button>
        </div>

        <div className="trk-stages" role="group" aria-label="Filter by stage">
          {['', ...STAGES].map((s) => (
            <button key={s || 'all'} type="button" className={`trk-stage${filter === s ? ' on' : ''}`} data-stage={s || 'all'} aria-pressed={filter === s} onClick={() => setFilter(filter === s ? '' : s)}>
              <b>{s ? counts[s] : items.length}</b>
              <span>{s ? LABEL[s] : 'All'}</span>
            </button>
          ))}
        </div>

        <p className={`trk-message${message.bad ? ' bad' : ''}`} role="status">{message.text}</p>

        <div ref={listRef} tabIndex={-1} className="trk-wrap" aria-label="Applications">
          {!items.length ? (
            <div className="trk-empty">
              <h3>No jobs here yet</h3>
              <p>Save a job you like, or add one with the form below. Then change its stage as things move: saved, applied, interview, offer.</p>
            </div>
          ) : !shown.length ? (
            <div className="trk-empty">
              <p>Nothing in "{LABEL[filter]}" right now.</p>
              <button type="button" className="btn btn-secondary" onClick={() => setFilter('')}>Show all</button>
            </div>
          ) : (
            <ul className="trk-list">
              {shown.map((item) => {
                const stage = stageOf(item);
                const followUp = stage === 'applied' && now - new Date(item.at).getTime() >= FOLLOWUP_DAYS * DAY;
                const asking = confirming === item.url;
                return (
                  <li key={item.url} className="trk-item" data-stage={stage}>
                    <div className="trk-top">
                      <div className="trk-main">
                        <b>{item.title || item.company || 'Untitled job'}</b>
                        {item.title && item.company && <span>{item.company}</span>}
                        {isWebLink(item.url) && (
                          <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the job page for ${nameOf(item)} (new tab)`}>Open job page ↗</a>
                        )}
                      </div>
                      <select className="trk-select" value={stage} aria-label={`Stage of ${nameOf(item)}`} onChange={(e) => attempt(() => updateItem(item.url, { stage: e.target.value }), `Moved to ${LABEL[e.target.value]}.`)}>
                        {STAGES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
                      </select>
                    </div>
                    <input
                      key={item.note || ''}
                      type="text"
                      className="input-field trk-note"
                      defaultValue={item.note || ''}
                      maxLength={300}
                      placeholder="Add a short note (HR name, next step...)"
                      aria-label={`Note for ${nameOf(item)}`}
                      onBlur={(e) => saveNote(item, e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    />
                    <div className="trk-foot">
                      <span>Last change: {formatDate(item.at)}</span>
                      {followUp && <span className="trk-follow" title="No change for 7 days or more. A short, polite message can help.">Follow up?</span>}
                      <button
                        type="button"
                        className={`trk-remove${asking ? ' sure' : ''}`}
                        aria-label={`${asking ? 'Confirm remove' : 'Remove'} ${nameOf(item)}`}
                        onClick={() => remove(item)}
                        onBlur={() => setConfirming('')}
                        onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(''); }}
                      >
                        {asking ? 'Confirm remove' : 'Remove'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section className="card" aria-labelledby="trk-add-title">
        <h2 id="trk-add-title">Add a job by hand</h2>
        <form className="trk-form" onSubmit={add} noValidate>
          <label>
            <span>Company</span>
            <input type="text" className="input-field" maxLength={120} autoComplete="off" {...field('company')} />
          </label>
          <label>
            <span>Job title</span>
            <input type="text" className="input-field" maxLength={160} autoComplete="off" {...field('title')} />
          </label>
          <label className="trk-wide">
            <span>Link (optional)</span>
            <input type="text" inputMode="url" className="input-field" autoComplete="off" placeholder="https://..." {...field('link')} />
          </label>
          <button type="submit" className="btn">Add job</button>
        </form>
        {message.bad && <p className="trk-message bad" aria-hidden="true">{message.text}</p>}
      </section>
    </div>
  );
}
