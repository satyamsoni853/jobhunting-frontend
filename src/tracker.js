// Application tracker: the jobs a person saved or applied to. Kept only in this browser (localStorage).
const KEY = 'jh_tracker';
export const STAGES = ['saved', 'applied', 'interview', 'offer', 'rejected'];

export function readItems() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event('jh-tracker'));
}

// item: { url, company, title?, stage? }. The url identifies it: adding it again only moves the stage forward.
export function saveItem(item) {
  const list = readItems();
  const old = list.find((x) => x.url === item.url);
  const stage = STAGES.includes(item.stage) ? item.stage : 'saved';
  if (old) {
    if (STAGES.indexOf(stage) > STAGES.indexOf(old.stage)) Object.assign(old, { stage, at: new Date().toISOString() });
  } else {
    list.unshift({ url: item.url, company: item.company || '', title: item.title || '', note: '', stage, at: new Date().toISOString() });
  }
  write(list);
}

export function updateItem(url, patch) {
  write(readItems().map((x) => (x.url === url ? { ...x, ...patch, at: new Date().toISOString() } : x)));
}

export function removeItem(url) {
  write(readItems().filter((x) => x.url !== url));
}

// calls back whenever the list changes, in this tab or another; returns the unsubscribe function
export function onChange(fn) {
  window.addEventListener('jh-tracker', fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener('jh-tracker', fn);
    window.removeEventListener('storage', fn);
  };
}
