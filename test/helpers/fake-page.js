// Minimal fake browser page for exercising collect() in Node.
export function fakeStorage(obj = {}) {
  const keys = Object.keys(obj);
  return { get length() { return keys.length; }, key: (i) => keys[i], getItem: (k) => (k in obj ? obj[k] : null) };
}

export function makeWindow({ href = 'https://www.example.com/', scripts = [], cookie = '', local = {}, session = {},
  resources = [], globals = {}, fetch, selectors = {} } = {}) {
  const scriptEls = scripts.map((s) => ({ src: s.src || '', textContent: s.text || '', type: s.type || '', id: s.id || '' }));
  const u = new URL(href);
  const win = {
    location: { href, hostname: u.hostname, origin: u.origin },
    document: {
      cookie,
      scripts: scriptEls,
      body: { appendChild() {}, removeChild() {} },
      documentElement: {},
      createElement: () => ({ style: {}, contentWindow: {}, remove() {} }),
      querySelector: (sel) => selectors[sel] || null,
    },
    localStorage: fakeStorage(local),
    sessionStorage: fakeStorage(session),
    performance: { getEntriesByType: () => resources.map((name) => ({ name })) },
    fetch: fetch || (async () => { throw new Error('no network'); }),
    ...globals,
  };
  return win;
}

/** Run fn with globalThis.window set to win, restoring afterwards. */
export async function withWindow(win, fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const prev = globalThis.window;
  globalThis.window = win;
  try { return await fn(); } finally { if (had) globalThis.window = prev; else delete globalThis.window; }
}
