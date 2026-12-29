// The newest version of each Chrome extension. Raise it here whenever the ZIP in public/ is rebuilt.
export const EXTENSIONS = {
  linkedin: { name: 'LinkedIn (SlotSync LeadFlow)', latest: '1.1.0', zip: '/slotsync-leadflow-extension.zip' },
  naukri: { name: 'Naukri Auto Apply', latest: '2.13.1', zip: '/naukri-auto-apply-extension.zip' },
  indeed: { name: 'Indeed Auto Apply', latest: '1.11.1', zip: '/indeed-auto-apply-extension.zip' },
};

// true when the installed version is older (very old extensions send no version at all)
export function isOutdated(app, installed) {
  const have = String(installed || '0').split('.').map(Number);
  const want = EXTENSIONS[app].latest.split('.').map(Number);
  for (let i = 0; i < Math.max(have.length, want.length); i++) {
    if ((have[i] || 0) !== (want[i] || 0)) return (have[i] || 0) < (want[i] || 0);
  }
  return false;
}
