import { useEffect, useRef, useState } from 'react';
import './naukri.css';

// Talks to the "Naukri Auto Apply" extension in this browser. The numbers never go to the server.
const EVERY = 3 * 60 * 60 * 1000; // an automatic run at most every 3 hours
const send = (type) => window.postMessage({ src: 'jh-naukri', type }, window.location.origin);

// the Access Key (owner) or the visitor's Gmail session, as the rest of the site stores them
const secretFor = (mode) => (localStorage.getItem(mode === 'user' ? 'um_token' : 'jobhunting_key') || '').trim();

const BY = { you: 'your answer', saved: 'from your profile', AI: 'AI', auto: 'auto guess' };
const tell = (type, data) => window.postMessage({ src: 'jh-naukri', type, ...data }, window.location.origin);

// One question: what will be answered next time, editable
function Answer({ question, saved = '', options = [], by }) {
  const [draft, setDraft] = useState(null);
  const value = draft ?? (saved || options[0] || '');
  const save = () => {
    if (!value.trim()) return;
    tell('ANSWER', { question, value });
    setDraft(null);
  };
  return (
    <li className="nk-qa">
      <p>{question}</p>
      <div>
        {options.length ? (
          <select value={value} onChange={(e) => setDraft(e.target.value)}>
            {options.map((o) => <option key={o}>{o}</option>)}
          </select>
        ) : (
          <input type="text" value={value} placeholder="Your answer" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        )}
        <button className="btn nk-btn" onClick={save} disabled={Boolean(by) && draft === null}>Save</button>
        {by && <button className="btn btn-secondary nk-btn" onClick={() => tell('FORGET', { question })}>Delete</button>}
      </div>
      <span className="nk-muted">{by ? BY[by] || by : 'waiting for your answer'}</span>
    </li>
  );
}

const FIELDS = [
  ['dob', 'Date of birth', 'date'], ['pan', 'PAN number'], ['gender', 'Gender'], ['marital', 'Marital status'],
  ['phone', 'Mobile number'], ['email', 'Email'], ['address', 'Address'], ['pincode', 'PIN code'],
  ['qualification', 'Highest qualification'], ['college', 'College'], ['passingYear', 'Passing year'], ['graduation', 'Graduation % / CGPA'],
  ['twelfth', '12th %'], ['tenth', '10th %'], ['languages', 'Spoken languages'], ['linkedin', 'LinkedIn link'],
  ['github', 'GitHub link'], ['portfolio', 'Portfolio link'],
];

function Details({ saved }) {
  const [draft, setDraft] = useState(null);
  const values = draft ?? saved ?? {};
  const save = (e) => {
    e.preventDefault();
    tell('DETAILS', { details: values });
    setDraft(null);
  };
  return (
    <form className="card nk-gap" onSubmit={save}>
      <h3>Basic details</h3>
      <p className="nk-muted">Used when a job asks for them. Kept only in your browser. Empty fields are never filled.</p>
      <p className="nk-warn">A PAN or date of birth saved here goes to whoever posted the job, fake posts included. Leave them empty if unsure.</p>
      <div className="nk-fields">
        {FIELDS.map(([key, label, type = 'text']) => (
          <label key={key}>{label}
            <input type={type} value={values[key] || ''} autoComplete="off" onChange={(e) => setDraft({ ...values, [key]: e.target.value })} />
          </label>
        ))}
      </div>
      <button className="btn nk-btn" type="submit" disabled={draft === null}>Save details</button>
    </form>
  );
}

export default function Naukri({ mode }) {
  const [ext, setExt] = useState(null);
  const [checked, setChecked] = useState(false);
  const [auto, setAuto] = useState(() => localStorage.getItem('jh_naukri_auto') !== 'off');
  const started = useRef(false);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.source === window && e.origin === window.location.origin && e.data?.src === 'na-ext') setExt(e.data.state);
    };
    window.addEventListener('message', onMessage);
    send('STATUS');
    const poll = setInterval(() => send('STATUS'), 5000);
    const giveUp = setTimeout(() => setChecked(true), 2500);
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, []);

  // HR mails found on Naukri leave from the account of the tab that is open
  const connected = Boolean(ext);
  useEffect(() => {
    if (!connected) return undefined;
    const link = () => {
      const secret = secretFor(mode);
      if (secret) window.postMessage({ src: 'jh-naukri', type: 'LINK', mode, secret }, window.location.origin);
    };
    link();
    const t = setInterval(link, 30000); // picks up a key typed or a Gmail connected later
    return () => clearInterval(t);
  }, [connected, mode]);

  // Starts by itself while the site is open, but never again after a login or robot-check stop
  useEffect(() => {
    if (!ext || !auto || ext.running || started.current) return;
    if (/log ?in|robot|limit/i.test(ext.note) && ext.today > 0) return;
    if (/log ?in|robot/i.test(ext.note)) return;
    if (ext.today >= ext.limit) return;
    if (Date.now() - Number(localStorage.getItem('jh_naukri_last') || 0) < EVERY) return;
    started.current = true;
    localStorage.setItem('jh_naukri_last', String(Date.now()));
    send('START');
  }, [ext, auto]);

  const toggle = (on) => {
    setAuto(on);
    localStorage.setItem('jh_naukri_auto', on ? 'on' : 'off');
  };
  const start = () => {
    localStorage.setItem('jh_naukri_last', String(Date.now()));
    send('START');
  };

  if (!ext) {
    return (
      <div className="card">
        <h3>{checked ? 'Extension not found' : 'Looking for the extension…'}</h3>
        {checked && (
          <>
            <p className="nk-muted">Naukri auto apply runs through a Chrome extension, on your own Naukri login.</p>
            <ol className="nk-steps">
              <li>Download the ZIP and extract it.</li>
              <li>Open <code>chrome://extensions</code>, turn on Developer mode, press Load unpacked and pick the folder.</li>
              <li>Log in to Naukri, then refresh this page.</li>
              <li>Already added it? Just refresh this page (F5).</li>
            </ol>
            <a className="btn nk-download" href="/naukri-auto-apply-extension.zip" download>Download extension (ZIP)</a>
            <p className="nk-muted">Naukri does not like automation and may restrict an account. Keep the daily limit low.</p>
          </>
        )}
      </div>
    );
  }

  const numbers = [
    [ext.today, `applied today (limit ${ext.limit})`],
    [ext.total.applied, 'applied in all'],
    [ext.total.manual, 'not applied: need you'],
    [ext.total.skipped + ext.total.external, 'skipped (company site too)'],
    [ext.mailed, 'HR mails queued'],
  ];

  return (
    <>
      <div className="card">
        <div className="nk-head">
          <div>
            <h3>{ext.waiting ? '🟡 Waiting for the next search' : ext.running ? '🟢 Applying now' : '⚪ Not running'}</h3>
            <p className="nk-muted">
              {ext.running && !ext.waiting ? ext.current || `${ext.queued} jobs in line` : ext.note || 'Extension connected'}
              {ext.name && <> · Naukri: <span className="nk-name">{ext.name}</span></>}
              {' '}· v{ext.version}
            </p>
          </div>
          <button className={`btn nk-btn ${ext.running ? 'btn-secondary' : ''}`} onClick={ext.running ? () => send('STOP') : start}>
            {ext.running ? 'Stop' : 'Start now'}
          </button>
        </div>
        <label className="nk-toggle">
          <input type="checkbox" checked={auto} onChange={(e) => toggle(e.target.checked)} />
          Auto apply while this site is open (every 3 hours)
        </label>
        {ext.testMode && <p className="nk-warn">Test mode is on in the extension: jobs are listed, not applied.</p>}
        {ext.mailer !== mode && (
          <p className="nk-warn">
            {mode === 'user' ? 'Connect your Gmail in Send mail' : 'Enter the Access Key in Auto Hunter'}, so an HR email found in a job gets your mail.
          </p>
        )}
        {ext.mailer === mode && <p className="nk-muted">HR emails found in jobs are mailed from {mode === 'user' ? 'your connected Gmail' : 'the sender Gmail'}.</p>}
        {!ext.resume && <p className="nk-warn">Choose your resume in the box on Naukri, so it is uploaded again before each run.</p>}
        {ext.needsAnswer > 0 && <p className="nk-warn">{ext.needsAnswer} question(s) wait for your answer in the box on Naukri.</p>}
      </div>

      <ul className="nk-numbers">
        {numbers.map(([n, label]) => (
          <li key={label}><b>{n}</b><span>{label}</span></li>
        ))}
      </ul>

      <div className="card">
        <h3>Questions and answers</h3>
        <p className="nk-muted">What the extension answers when Naukri asks again. Check the auto guesses and correct any that are wrong.</p>
        {!ext.answers?.length && !ext.pending?.length && <p className="nk-muted">No questions yet.</p>}
        <ul className="nk-list">
          {ext.pending?.map((p) => <Answer key={`p-${p.question}`} question={p.question} options={p.options} />)}
          {ext.answers?.map((a) => <Answer key={a.q} question={a.q} saved={a.a} by={a.by} />)}
        </ul>
      </div>

      {ext.details && <Details saved={ext.details} />}

      <div className="card nk-gap">
        <h3>Skipped jobs ({ext.skippedJobs?.length || 0})</h3>
        <p className="nk-muted">Open any of these to apply by hand. Each one is removed after 24 hours.</p>
        <ul className="nk-list nk-scroll">
          {ext.skippedJobs?.map((j) => (
            <li key={j.url}>
              <div>
                <a href={j.url} target="_blank" rel="noreferrer">{j.title} ↗</a>
                <p className="nk-muted">{j.company} · {j.why}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="card nk-gap">
        <h3>Recent jobs</h3>
        {ext.recent.length === 0 && <p className="nk-muted">Nothing yet.</p>}
        <ul className="nk-list">
          {ext.recent.map((j) => (
            <li key={`${j.at}${j.url}`}>
              <span className={`nk-badge ${j.status}`}>{j.status}</span>
              <div>
                <a href={j.url} target="_blank" rel="noreferrer">{j.title}</a>
                <p className="nk-muted">{j.company} · {new Date(j.at).toLocaleString('en-IN')}</p>
                {j.why && <p className="nk-why">{j.why}</p>}
                {j.hrEmail && <p className="nk-muted">✉ {j.hrEmail} · {j.mail}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
