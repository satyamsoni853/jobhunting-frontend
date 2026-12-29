import { useEffect, useRef, useState } from 'react';
import './naukri.css';
import { isOutdated } from './extensions.js';
import { toast } from './toastBus.js';

// Talks to the "Naukri Auto Apply" or "Indeed Auto Apply" extension in this browser. The numbers never go to the server.
const EVERY = 3 * 60 * 60 * 1000; // an automatic run at most every 3 hours
const APPS = {
  naukri: { name: 'Naukri', out: 'jh-naukri', back: 'na-ext', zip: '/naukri-auto-apply-extension.zip', auto: true },
  // Indeed checks for robots much sooner, so its runs start only when asked, unless switched on
  indeed: { name: 'Indeed', out: 'jh-indeed', back: 'in-ext', zip: '/indeed-auto-apply-extension.zip', auto: false },
};

// the Access Key (owner) or the visitor's Gmail session, as the rest of the site stores them
const secretFor = (mode) => (localStorage.getItem(mode === 'user' ? 'um_token' : 'jobhunting_key') || '').trim();

const BY = { you: 'your answer', saved: 'from your profile', AI: 'AI', auto: 'auto guess' };

// One question: what will be answered next time, editable
function Answer({ question, saved = '', options = [], by, tell }) {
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

// The person's own floor: asked before the first run
function Salary({ monthly, paidOnly, tell }) {
  const [draft, setDraft] = useState(null);
  const [only, setOnly] = useState(null);
  const value = draft ?? (monthly ?? '');
  const skip = only ?? paidOnly;
  const save = (e) => {
    e.preventDefault();
    if (value === '') return;
    tell('SALARY', { monthly: Number(value), paidOnly: skip });
    setDraft(null);
    setOnly(null);
  };
  return (
    <form className="card nk-gap" onSubmit={save}>
      <h3>Minimum salary per month</h3>
      <p className="nk-muted">Jobs that pay less are skipped. Enter 0 for any salary.</p>
      {monthly === null && <p className="nk-warn">Enter this once before the first run.</p>}
      <div className="nk-fields">
        <label>Amount in ₹<input type="number" min="0" step="1000" value={value} placeholder="e.g. 30000" onChange={(e) => setDraft(e.target.value)} /></label>
      </div>
      <label className="nk-toggle">
        <input type="checkbox" checked={skip} onChange={(e) => setOnly(e.target.checked)} />
        Also skip jobs that do not show their pay
      </label>
      <button className="btn nk-btn" type="submit" disabled={value === '' || (draft === null && only === null)}>Save salary</button>
    </form>
  );
}

// did the extension really keep what was typed? (it sends the PAN back masked)
const kept = (typed, saved = {}) => Object.entries(typed).every(([k, v]) => {
  const want = String(v || '').trim();
  const have = saved[k] || '';
  return k === 'pan' && want ? have.slice(-4) === want.slice(-4) : have === want;
});

// The Naukri details are the ones Indeed uses too. The PAN reaches this page masked, so it cannot be compared or copied from here.
const sameDetails = (a = {}, b = {}) => FIELDS.every(([k]) => k === 'pan' || (a[k] || '') === (b[k] || ''));
const hasDetails = (d) => Boolean(d) && Object.values(d).some(Boolean);

// what is typed but not saved yet survives a page refresh (never the PAN)
const readDraft = (key) => {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
};

function Details({ saved, tell, app, name }) {
  const draftKey = `jh_${app}_details_draft`;
  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const [sent, setSent] = useState(null); // waiting for the extension to confirm
  const values = draft ?? saved ?? {};
  const edit = (key, value) => {
    const next = { ...values, [key]: value };
    setDraft(next);
    setSent(null);
    setDone(false);
    sessionStorage.setItem(draftKey, JSON.stringify({ ...next, pan: saved?.pan || '' }));
  };
  const save = (e) => {
    e.preventDefault();
    tell('DETAILS', { details: values });
    // saved on the Naukri tab: the Indeed extension gets the same details
    if (app === 'naukri') window.postMessage({ src: 'jh-indeed', type: 'DETAILS', details: values }, window.location.origin);
    setSent(values);
  };

  // the typed values are let go only after the extension sends the same values back
  const [done, setDone] = useState(false);
  if (sent && kept(sent, saved)) {
    setSent(null);
    setDraft(null);
    setDone(true);
  }
  useEffect(() => {
    if (done) sessionStorage.removeItem(draftKey);
  }, [done, draftKey]);
  useEffect(() => {
    if (!sent) return undefined;
    const t = setTimeout(() => {
      setSent(null);
      toast('err', 'Details were not saved. Refresh this page (F5) and press Save again.');
    }, 4000);
    return () => clearTimeout(t);
  }, [sent]);

  return (
    <form className="card nk-gap" onSubmit={save}>
      <h3>Basic details</h3>
      <p className="nk-muted">Used when a job asks for them. Kept only in your browser, in the {name} extension. Empty fields are never filled.</p>
      <p className="nk-warn">A PAN or date of birth saved here goes to whoever posted the job, fake posts included. Leave them empty if unsure.</p>
      <div className="nk-fields">
        {FIELDS.map(([key, label, type = 'text']) => (
          <label key={key}>{label}
            <input type={type} value={values[key] || ''} maxLength={299} autoComplete="off" onChange={(e) => edit(key, e.target.value)} />
          </label>
        ))}
      </div>
      <button className="btn nk-btn" type="submit" disabled={draft === null || sent !== null}>{sent ? 'Saving…' : 'Save details'}</button>
      {done && <p className="nk-muted">✓ Saved in the {name} extension.</p>}
    </form>
  );
}

export default function Naukri({ mode, app = 'naukri' }) {
  const { name, out, back, zip, auto: autoByDefault } = APPS[app];
  const autoKey = `jh_${app}_auto`;
  const lastKey = `jh_${app}_last`;
  const replied = useRef(0); // when the extension last answered
  const tell = (type, data) => {
    const asked = Date.now();
    window.postMessage({ src: out, type, ...data }, window.location.origin);
    setTimeout(() => {
      if (replied.current < asked) toast('err', `The ${name} extension did not answer. Refresh this page (F5) and try again.`);
    }, 4000);
  };
  const [ext, setExt] = useState(null);
  const [checked, setChecked] = useState(false);
  const [auto, setAuto] = useState(() => (localStorage.getItem(autoKey) ?? (autoByDefault ? 'on' : 'off')) === 'on');
  const started = useRef(false);

  // on the Indeed tab: what the Naukri extension has saved (it wins over Indeed's own copy)
  const [fromNaukri, setFromNaukri] = useState(null);
  useEffect(() => {
    if (app !== 'indeed') return undefined;
    const onNaukri = (e) => {
      if (e.source === window && e.origin === window.location.origin && e.data?.src === 'na-ext') setFromNaukri(e.data.state.details || null);
    };
    window.addEventListener('message', onNaukri);
    return () => window.removeEventListener('message', onNaukri);
  }, [app]);
  const shared = hasDetails(fromNaukri);
  const outOfStep = shared && Boolean(ext?.details) && !sameDetails(fromNaukri, ext.details);
  useEffect(() => {
    if (outOfStep) window.postMessage({ src: out, type: 'DETAILS', details: fromNaukri }, window.location.origin);
  }, [outOfStep, fromNaukri, out]);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.source === window && e.origin === window.location.origin && e.data?.src === back) {
        replied.current = Date.now();
        setExt(e.data.state);
      }
    };
    const send = (type) => window.postMessage({ src: out, type }, window.location.origin);
    window.addEventListener('message', onMessage);
    send('STATUS');
    const poll = setInterval(() => send('STATUS'), 5000);
    const giveUp = setTimeout(() => setChecked(true), 2500);
    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, [out, back]);

  // HR mails found in jobs leave from the account of the tab that is open
  const connected = Boolean(ext);
  useEffect(() => {
    if (!connected) return undefined;
    const link = () => {
      const secret = secretFor(mode);
      if (secret) window.postMessage({ src: out, type: 'LINK', mode, secret }, window.location.origin);
    };
    link();
    const t = setInterval(link, 30000); // picks up a key typed or a Gmail connected later
    return () => clearInterval(t);
  }, [connected, mode, out]);

  // Starts by itself while the site is open, but never again after a login or robot-check stop
  useEffect(() => {
    if (!ext || !auto || isOutdated(app, ext.version) || ext.running || started.current || ext.salary === null) return;
    if (/log ?in|robot|limit/i.test(ext.note) && ext.today > 0) return;
    if (/log ?in|robot/i.test(ext.note)) return;
    if (ext.today >= ext.limit) return;
    if (Date.now() - Number(localStorage.getItem(lastKey) || 0) < EVERY) return;
    started.current = true;
    localStorage.setItem(lastKey, String(Date.now()));
    window.postMessage({ src: out, type: 'START' }, window.location.origin);
  }, [ext, auto, app, out, lastKey]);

  const toggle = (on) => {
    setAuto(on);
    localStorage.setItem(autoKey, on ? 'on' : 'off');
  };
  const start = () => {
    localStorage.setItem(lastKey, String(Date.now()));
    tell('START');
  };

  if (!ext) {
    return (
      <div className="card">
        <h3>{checked ? 'Extension not found' : 'Looking for the extension…'}</h3>
        {checked && (
          <>
            <p className="nk-muted">{name} auto apply runs through a Chrome extension, on your own {name} login.</p>
            <ol className="nk-steps">
              <li>Download the ZIP and extract it.</li>
              <li>Open <code>chrome://extensions</code>, turn on Developer mode, press Load unpacked and pick the folder.</li>
              <li>Log in to {name}{app === 'indeed' && ' and Naukri (your details are read from the Naukri profile)'}, then refresh this page.</li>
              <li>Already added it? Just refresh this page (F5).</li>
            </ol>
            <a className="btn nk-download" href={zip} download>Download extension (ZIP)</a>
            <p className="nk-muted">{name} does not like automation and may restrict an account. Keep the daily limit low.</p>
          </>
        )}
      </div>
    );
  }

  const old = isOutdated(app, ext.version);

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
              {ext.name && <> · {name}: <span className="nk-name">{ext.name}</span></>}
              {' '}· v{ext.version}
            </p>
          </div>
          <button className={`btn nk-btn ${ext.running ? 'btn-secondary' : ''}`} onClick={ext.running ? () => tell('STOP') : start} disabled={!ext.running && (old || ext.salary === null)}>
            {ext.running ? 'Stop' : 'Start now'}
          </button>
        </div>
        {old && <p className="nk-warn">Your extension is old. <a href={zip} download>Download the new ZIP</a>, replace the old files, reload it at chrome://extensions and refresh this page.</p>}
        <label className="nk-toggle">
          <input type="checkbox" checked={auto} onChange={(e) => toggle(e.target.checked)} />
          Auto apply while this site is open (every 3 hours)
        </label>
        {app === 'indeed' ? (
          <label className="nk-toggle">
            <input type="checkbox" checked={ext.testMode} onChange={(e) => tell('TEST', { on: e.target.checked })} />
            Test mode: forms are filled, Submit is not pressed
          </label>
        ) : ext.testMode && <p className="nk-warn">Test mode is on in the extension: jobs are listed, not applied.</p>}
        {ext.mailer !== mode && (
          <p className="nk-warn">
            {mode === 'user' ? 'Connect your Gmail in Send mail' : 'Enter the Access Key in Auto Hunter'}, so an HR email found in a job gets your mail.
          </p>
        )}
        {ext.mailer === mode && <p className="nk-muted">HR emails found in jobs are mailed from {mode === 'user' ? 'your connected Gmail' : 'the sender Gmail'}.</p>}
        {app === 'naukri' && !ext.resume && <p className="nk-warn">Choose your resume in the box on Naukri, so it is uploaded again before each run.</p>}
        {ext.needsAnswer > 0 && <p className="nk-warn">{ext.needsAnswer} question(s) wait for your answer in the box on {name}.</p>}
      </div>

      {ext.salary !== undefined && <Salary monthly={ext.salary} paidOnly={Boolean(ext.paidOnly)} tell={tell} />}

      <ul className="nk-numbers">
        {numbers.map(([n, label]) => (
          <li key={label}><b>{n}</b><span>{label}</span></li>
        ))}
      </ul>

      <div className="card">
        <h3>Questions and answers</h3>
        <p className="nk-muted">What the extension answers when {name} asks again. Check the auto guesses and correct any that are wrong.</p>
        {!ext.answers?.length && !ext.pending?.length && <p className="nk-muted">No questions yet.</p>}
        <ul className="nk-list">
          {ext.pending?.map((p) => <Answer key={`p-${p.question}`} question={p.question} options={p.options} tell={tell} />)}
          {ext.answers?.map((a) => <Answer key={a.q} question={a.q} saved={a.a} by={a.by} tell={tell} />)}
        </ul>
      </div>

      {ext.details && (shared ? (
        <div className="card nk-gap">
          <h3>Basic details</h3>
          <p className="nk-muted">Indeed uses the details saved on the Naukri tab. Change them there. For the PAN, type it there once and press Save.</p>
        </div>
      ) : <Details saved={ext.details} tell={tell} app={app} name={name} />)}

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
