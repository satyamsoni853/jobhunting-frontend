import { useEffect, useState } from 'react';
import { EXTENSIONS, isOutdated } from './extensions.js';
import './extension-update.css';

const SOURCES = { 'jh-agent': 'linkedin', 'na-ext': 'naukri', 'in-ext': 'indeed' };

// Pop-up shown when an installed extension is older than the one on this site. Starting it stays off until it is updated.
export default function ExtensionUpdate() {
  const [versions, setVersions] = useState({}); // app -> installed version of the extensions that answered
  const [later, setLater] = useState(false);

  useEffect(() => {
    const onMessage = (e) => {
      const app = SOURCES[e.data?.src];
      if (e.source !== window || !app || !e.data.state) return;
      const version = (app === 'linkedin' ? e.data.state.extVersion : e.data.state.version) || '';
      setVersions((v) => (v[app] === version ? v : { ...v, [app]: version }));
    };
    window.addEventListener('message', onMessage);
    // ask every extension, also the ones whose page is not open
    const ask = () => {
      window.postMessage({ src: 'jh-site', type: 'PING' }, window.location.origin);
      window.postMessage({ src: 'jh-naukri', type: 'STATUS' }, window.location.origin);
      window.postMessage({ src: 'jh-indeed', type: 'STATUS' }, window.location.origin);
    };
    ask();
    const t = setTimeout(ask, 2000);
    return () => {
      clearTimeout(t);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const old = Object.keys(versions).filter((app) => isOutdated(app, versions[app]));
  if (later || !old.length) return null;

  return (
    <div className="ext-back" role="dialog" aria-modal="true" aria-labelledby="ext-title">
      <div className="ext-box">
        <h3 id="ext-title">Update your extension before using it</h3>
        <ul>
          {old.map((app) => (
            <li key={app}>
              <div>
                <b>{EXTENSIONS[app].name}</b>
                <span>{versions[app] ? `You have v${versions[app]}` : 'You have an old version'}, new is v{EXTENSIONS[app].latest}</span>
              </div>
              <a className="btn" href={EXTENSIONS[app].zip} download>Download</a>
            </li>
          ))}
        </ul>
        <ol>
          <li>Download the ZIP and extract it over your old extension folder (replace the files).</li>
          <li>Open <code>chrome://extensions</code> and press the reload icon on that extension.</li>
          <li>Refresh this page.</li>
        </ol>
        <div className="ext-actions">
          <button type="button" className="btn" onClick={() => window.location.reload()}>I have updated, refresh</button>
          <button type="button" className="btn btn-secondary" onClick={() => setLater(true)}>Later</button>
        </div>
      </div>
    </div>
  );
}
