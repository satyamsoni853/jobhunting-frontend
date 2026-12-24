import { useEffect, useMemo, useState } from 'react';
import { readItems, saveItem, onChange } from './tracker.js';
import './careers.css';

const PAGE = 48;
const KINDS = [
  ['all', 'All'],
  ['famous', 'Famous'],
  ['remote', 'Remote'],
];
const REGIONS = { worldwide: 'Worldwide', americas: 'Americas', europe: 'Europe', apac: 'Asia Pacific' };
const STAGE_LABEL = { applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected' };

const regionName = (r) => REGIONS[r] || r;
const isWeb = (url) => /^https?:\/\//i.test(url || '');
// the tracker identifies an entry by its url; a company without a web link gets a stable key of its own
const trackKey = (c) => (isWeb(c.url) ? c.url : `company:${c.name}`);
const readStages = () => Object.fromEntries(readItems().map((x) => [x.url, x.stage]));

export default function CareersBoard() {
  const [companies, setCompanies] = useState([]);
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [region, setRegion] = useState('');
  const [tech, setTech] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [stages, setStages] = useState(readStages);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    let live = true;
    fetch('/companies.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((list) => {
        if (!Array.isArray(list)) throw new Error('Not a list');
        if (!live) return;
        setCompanies(list.filter((c) => c && typeof c.name === 'string'));
        setStatus('ready');
      })
      .catch(() => live && setStatus('error'));
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(() => onChange(() => setStages(readStages())), []);

  const regions = useMemo(() => [...new Set(companies.map((c) => c.region).filter(Boolean))].sort(), [companies]);
  const techs = useMemo(
    () => [...new Set(companies.flatMap((c) => c.tech || []))].sort((a, b) => a.localeCompare(b)),
    [companies],
  );

  const found = useMemo(() => {
    const text = q.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (kind === 'all' || (kind === 'famous') === Boolean(c.famous)) &&
        (!region || c.region === region) &&
        (!tech || (c.tech || []).includes(tech)) &&
        (!text || [c.name, ...(c.tech || [])].some((s) => String(s).toLowerCase().includes(text))),
    );
  }, [companies, q, kind, region, tech]);

  // every filter change starts again from the first page
  const filterBy = (set) => (value) => {
    set(value);
    setLimit(PAGE);
  };
  const changeQ = filterBy(setQ);
  const changeKind = filterBy(setKind);
  const changeRegion = filterBy(setRegion);
  const changeTech = filterBy(setTech);

  const track = (c, stage) => {
    try {
      saveItem({ url: trackKey(c), company: c.name, stage });
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  };

  const retry = () => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  };

  return (
    <div className="card careers">
      <h2>🏢 Career pages</h2>
      <p className="card-sub">Open a company's career page and apply there. Your saved and applied companies stay in this browser.</p>

      {status === 'loading' && (
        <p className="card-sub" role="status">
          Loading companies...
        </p>
      )}

      {status === 'error' && (
        <div role="alert">
          <p className="tailor-error">⚠️ Could not load the company list.</p>
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={retry}>
              Try again
            </button>
          </div>
        </div>
      )}

      {status === 'ready' && (
        <>
          <div className="careers-filters">
            <input
              type="search"
              className="input-field"
              placeholder="Search company or tech..."
              aria-label="Search company or tech"
              value={q}
              onChange={(e) => changeQ(e.target.value)}
            />
            <select className="input-field" aria-label="Region" value={region} onChange={(e) => changeRegion(e.target.value)}>
              <option value="">All regions</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {regionName(r)}
                </option>
              ))}
            </select>
            <select className="input-field" aria-label="Tech" value={tech} onChange={(e) => changeTech(e.target.value)}>
              <option value="">All tech</option>
              {techs.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="careers-chips" role="group" aria-label="Company type">
            {KINDS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`ml-tab ${kind === id ? 'on' : ''}`}
                aria-pressed={kind === id}
                onClick={() => changeKind(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <p className="jobs-count" role="status">
            {found.length} compan{found.length === 1 ? 'y' : 'ies'} found
            {found.length > limit && ` · ${limit} shown`}
          </p>
          {saveError && (
            <p className="tailor-error" role="alert">
              ⚠️ Could not save this in your browser. Storage may be full or blocked.
            </p>
          )}

          {found.length === 0 ? (
            <p className="card-sub careers-empty">No company matches. Clear the search or change a filter.</p>
          ) : (
            <ul className="careers-grid">
              {found.slice(0, limit).map((c) => {
                const done = STAGE_LABEL[stages[trackKey(c)]];
                return (
                  <li key={`${c.name}|${c.url}`} className="careers-item">
                    <div className="careers-name">{c.name}</div>
                    <div className="tag-list">
                      {c.famous && <span className="tag warn">Famous</span>}
                      {c.region && <span className="tag good">{regionName(c.region)}</span>}
                      {(c.tech || []).slice(0, 5).map((t) => (
                        <span key={t} className="tag">
                          {t}
                        </span>
                      ))}
                      {(c.tech || []).length > 5 && (
                        <span className="tag" title={c.tech.slice(5).join(', ')}>
                          +{c.tech.length - 5}
                        </span>
                      )}
                    </div>
                    <div className="careers-actions">
                      {isWeb(c.url) && (
                        <a
                          className="btn btn-secondary"
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open careers page of ${c.name} (new tab)`}
                          onClick={() => track(c, 'saved')}
                          onAuxClick={(e) => e.button === 1 && track(c, 'saved')}
                        >
                          Open careers ↗
                        </a>
                      )}
                      {/* aria-disabled, not disabled: the button keeps keyboard focus after the click */}
                      <button
                        type="button"
                        className={`btn ${done ? 'btn-secondary careers-done' : ''}`}
                        aria-disabled={Boolean(done)}
                        aria-label={done ? `${c.name}: ${done}` : `Mark ${c.name} as applied`}
                        onClick={() => !done && track(c, 'applied')}
                      >
                        {done ? `✓ ${done}` : 'Mark applied'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {found.length > limit && (
            <div className="careers-more">
              <button type="button" className="btn btn-secondary" onClick={() => setLimit((n) => n + PAGE)}>
                Show more ({found.length - limit} left)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
