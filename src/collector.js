// collect(cfg) runs inside the page's MAIN world via chrome.scripting.executeScript({func: collect}).
// It MUST be fully self-contained: Chrome serializes the function source, so nothing outside its
// body (imports, module constants, helpers) is available at run time.
//
// Returns RawSignals: the raw page data that engine.js analyze() consumes.

export async function collect(cfg) {
  const t0 = Date.now();
  const w = globalThis.window || globalThis;
  const d = w.document || {};
  const errors = [];
  const LIMIT = {
    totalMs: 1200, inlineScanMs: 500, apiMs: 400, globalsMs: 250, refetchPhaseMs: 1500,
    globalCapture: 20 * 1024, globalCount: 60,
    value: 4096, resources: 500, dataLayer: 200,
    fragments: 20, fragmentBytes: 200 * 1024, scanBytes: 5 * 1024 * 1024,
    refetch: 3, refetchBytes: 1024 * 1024, refetchMs: 3000,
  };
  const EXPERIMENTISH = /experiment|treatment|variant|variation|bucket|feature|flag|cohort/i;
  const SKIP_GLOBAL = /^(webpackChunk|__claude|__core-js|regeneratorRuntime$|on[a-z]+$)/;

  function safe(label, fn, fallback) {
    try { return fn(); } catch (e) { errors.push(`${label}: ${(e && e.message) || e}`); return fallback; }
  }

  // JSON-safe clone with depth/size caps; drops functions, DOM nodes, cycles.
  function jsonSafe(value, maxDepth = 4, maxBytes = LIMIT.globalCapture) {
    let budget = maxBytes;
    const seen = new WeakSet();
    function walk(v, depth) {
      if (budget <= 0) return undefined;
      if (v === null || typeof v === 'boolean' || typeof v === 'number') { budget -= 8; return Number.isFinite(v) || typeof v !== 'number' ? v : null; }
      if (typeof v === 'string') { const s = v.length > LIMIT.value ? v.slice(0, LIMIT.value) : v; budget -= s.length + 2; return s; }
      if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint' || v === undefined) return undefined;
      if (typeof v !== 'object') return undefined;
      if (v.nodeType !== undefined && typeof v.nodeName === 'string') return undefined;
      if (seen.has(v) || depth >= maxDepth) return undefined;
      seen.add(v);
      if (v instanceof Map) v = Object.fromEntries(v);
      if (Array.isArray(v)) {
        const out = [];
        for (let i = 0; i < v.length && i < 500 && budget > 0; i++) {
          const x = safe('array item', () => walk(v[i], depth + 1), undefined);
          out.push(x === undefined ? null : x);
        }
        return out;
      }
      const out = {};
      let n = 0;
      for (const k of Object.keys(v)) {
        if (n++ >= 500 || budget <= 0) break;
        const x = safe(`prop ${k}`, () => walk(v[k], depth + 1), undefined);
        if (x !== undefined) { out[k] = x; budget -= k.length + 4; }
      }
      return out;
    }
    return walk(value, 0);
  }

  const url = safe('location', () => String(w.location.href), '');
  const host = safe('location', () => String(w.location.hostname), '');

  // ---- globals ----
  const baseline = safe('iframe baseline', () => {
    const f = d.createElement('iframe');
    f.style.display = 'none';
    d.body.appendChild(f);
    const names = new Set(Object.getOwnPropertyNames(f.contentWindow || {}));
    if (typeof f.remove === 'function') f.remove(); else d.body.removeChild(f);
    return names;
  }, new Set());
  const globalKeys = safe('global keys', () => Object.getOwnPropertyNames(w).filter((k) => !baseline.has(k) && !/^\d+$/.test(k)), []);
  const wanted = new Set(cfg.globals || []);
  const globals = {};
  let captured = 0;
  // Registry globals first (never skipped), then experiment-named ones, then the rest under a deadline.
  const ordered = [
    ...globalKeys.filter((k) => wanted.has(k)),
    ...globalKeys.filter((k) => !wanted.has(k) && EXPERIMENTISH.test(k)),
    ...globalKeys.filter((k) => !wanted.has(k) && !EXPERIMENTISH.test(k)),
  ];
  const globalsStart = Date.now();
  for (const k of ordered) {
    if (captured >= LIMIT.globalCount) break;
    const isWanted = wanted.has(k);
    if (!isWanted && Date.now() - globalsStart > LIMIT.globalsMs) { errors.push('globals: time budget reached'); break; }
    if (SKIP_GLOBAL.test(k) && !isWanted) continue;
    safe(`global ${k}`, () => {
      const v = w[k];
      if (typeof v === 'function') { if (isWanted) { globals[k] = '[function]'; captured++; } return; }
      if (v === null || v === undefined) return;
      if (isWanted || EXPERIMENTISH.test(k)) {
        const clone = jsonSafe(v, 4);
        if (clone !== undefined) { globals[k] = clone; captured++; }
        return;
      }
      // Cheap peek first; only clone fully when the value looks experiment-related.
      const peek = jsonSafe(v, 3, 4096);
      if (peek === undefined || !EXPERIMENTISH.test(JSON.stringify(peek))) return;
      const clone = jsonSafe(v, 4);
      if (clone !== undefined) { globals[k] = clone; captured++; }
    }, undefined);
  }

  // ---- vendor APIs (read-only) ----
  const vendorApi = {};
  const apiStart = Date.now();
  const api = (id, fn) => {
    if (Date.now() - apiStart > LIMIT.apiMs) return;
    const r = safe(`api ${id}`, fn, undefined);
    if (r !== undefined && r !== null) vendorApi[id] = jsonSafe(r, 5, 200 * 1024);
  };
  api('optimizely', () => {
    const o = w.optimizely;
    if (!o || typeof o.get !== 'function') return undefined;
    const state = o.get('state');
    const data = o.get('data') || {};
    const names = {};
    for (const [id, e] of Object.entries(data.experiments || {})) {
      names[id] = { name: e.name, variations: Object.fromEntries((e.variations || []).map((v) => [v.id, v.name])) };
    }
    return { active: state && state.getActiveExperimentIds ? state.getActiveExperimentIds() : [],
      variationMap: state && state.getVariationMap ? state.getVariationMap() : {}, experiments: names };
  });
  api('vwo', () => {
    if (!w._vwo_exp) return undefined;
    const ids = w._vwo_exp_ids || Object.keys(w._vwo_exp);
    const out = {};
    for (const id of ids) {
      const e = w._vwo_exp[id];
      if (!e) continue;
      out[id] = { name: e.name, type: e.type, ready: e.ready, combination_chosen: e.combination_chosen, comb_n: e.comb_n };
    }
    return out;
  });
  api('kameleoon', () => {
    const k = w.Kameleoon && w.Kameleoon.API && w.Kameleoon.API.Experiments;
    if (!k || typeof k.getActive !== 'function') return undefined;
    return k.getActive().map((e) => ({ id: e.id, name: e.name,
      variation: e.associatedVariation && { id: e.associatedVariation.id, name: e.associatedVariation.name } }));
  });
  api('abtasty', () => {
    const a = w.ABTasty;
    if (!a) return undefined;
    if (typeof a.getTestsOnPage === 'function') return a.getTestsOnPage();
    if (typeof a.getCampaignHistory === 'function') return { __history: a.getCampaignHistory() };
    return undefined;
  });
  api('posthog', () => {
    const ph = w.posthog;
    if (!ph) return undefined;
    if (ph.featureFlags && typeof ph.featureFlags.getFlagVariants === 'function') {
      const all = ph.featureFlags.getFlagVariants();
      if (all && Object.keys(all).length) return all;
    }
    // Public API (posthog.getFeatureFlag) for the flags this page has asked for.
    const props = ph.persistence && ph.persistence.props;
    const keys = Object.keys((props && props.$flag_call_reported) || {}).slice(0, 200);
    if (!keys.length || typeof ph.getFeatureFlag !== 'function') return undefined;
    const out = {};
    for (const k of keys) { const v = ph.getFeatureFlag(k, { send_event: false }); if (v !== undefined) out[k] = v; }
    return out;
  });
  api('growthbook', () => {
    const gb = w.growthbook || w._growthbook;
    if (!gb) return undefined;
    const results = typeof gb.getAllResults === 'function' ? gb.getAllResults() : null;
    const out = {};
    if (results) for (const [key, r] of results) out[key] = { variationId: r.result && r.result.variationId, value: r.result && r.result.value, inExperiment: r.result && r.result.inExperiment };
    return { results: out, features: typeof gb.getFeatures === 'function' ? Object.keys(gb.getFeatures() || {}) : [] };
  });
  api('statsig', () => {
    const g = w.__STATSIG__;
    const c = g && (g.firstInstance || Object.values(g.instances || {})[0]);
    if (!c) return undefined;
    const ctx = typeof c.getContext === 'function' ? c.getContext() : null;
    return (ctx && ctx.values) || (c._store && c._store._values) || null;
  });
  api('dynamic_yield', () => (w.DYO && typeof w.DYO.getUserObjectsAndVariations === 'function' ? w.DYO.getUserObjectsAndVariations() : undefined));
  api('adobe_target', () => (w.adobe && w.adobe.target ? { version: w.adobe.target.VERSION, meta: w.ttMETA || null } : undefined));

  // ---- resources & scripts ----
  const resources = safe('resources', () => w.performance.getEntriesByType('resource').map((r) => r.name).slice(0, LIMIT.resources), []);
  const scriptEls = safe('scripts', () => Array.from(d.scripts || []), []);
  const scripts = scriptEls.map((s) => s.src).filter(Boolean).slice(0, LIMIT.resources);

  // ---- cookies & storage ----
  const cookies = {};
  safe('cookies', () => String(d.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    const name = (i < 0 ? part : part.slice(0, i)).trim();
    if (name) cookies[name] = i < 0 ? '' : part.slice(i + 1).trim().slice(0, LIMIT.value);
  }), undefined);
  // SDK caches hold the actual assignments, so they may be much larger than ordinary values.
  const SDK_CACHE_KEY = /^(statsig\.cached|ld:|gbFeaturesCache|SPLITIO|amp-exp-|ph_.*_posthog|kameleoon|ABTasty)/;
  function readStorage(which) {
    const out = {};
    safe(which, () => {
      const st = w[which];
      for (let i = 0; i < st.length && i < 500; i++) {
        const k = st.key(i);
        const cap = SDK_CACHE_KEY.test(k) ? 256 * 1024 : LIMIT.value;
        out[k] = String(st.getItem(k) || '').slice(0, cap);
      }
    }, undefined);
    return out;
  }
  const local = readStorage('localStorage');
  const session = readStorage('sessionStorage');

  // ---- dataLayer ----
  const dataLayer = safe('dataLayer', () => (Array.isArray(w.dataLayer) ? w.dataLayer.slice(-LIMIT.dataLayer).map((e) => jsonSafe(e, 4, 8 * 1024)).filter((e) => e !== undefined) : []), []);

  // ---- inline JSON fragments ----
  const inline = [];
  let scanned = 0; // characters examined by the inline scan, including bracket walks
  function matchBracket(text, start, limit) {
    const open = text[start];
    const close = open === '[' ? ']' : '}';
    let depth = 0, inStr = false, q = '';
    const max = Math.min(text.length, start + LIMIT.fragmentBytes + 1, start + Math.max(0, limit));
    let i = start;
    for (; i < max; i++) {
      const ch = text[i];
      if (inStr) { if (ch === '\\') i++; else if (ch === q) inStr = false; continue; }
      if (ch === '"' || ch === "'") { inStr = true; q = ch; continue; }
      if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') { depth--; if (depth === 0) { scanned += i - start; return ch === close ? i : -1; } }
    }
    scanned += i - start;
    return -1; // unbalanced, over the size cap, or out of scan budget
  }
  function addFragment(source, container, data) {
    if (inline.length >= LIMIT.fragments || data === undefined) return;
    const s = safe('fragment size', () => JSON.stringify(data), '');
    if (s && s.length <= LIMIT.fragmentBytes) inline.push({ source, container, data });
  }
  safe('inline', () => {
    const scanStart = Date.now();
    const outOfBudget = () => inline.length >= LIMIT.fragments || Date.now() - scanStart > LIMIT.inlineScanMs || scanned > LIMIT.scanBytes;
    for (const s of scriptEls) {
      if (outOfBudget()) break;
      if (s.src) continue;
      const text = s.textContent || '';
      if (text.length > LIMIT.scanBytes) continue; // one oversized bundle must not end the scan
      scanned += text.length;
      const isJson = /json/i.test(s.type || '') || s.id === '__NEXT_DATA__';
      if (isJson && text.length <= LIMIT.fragmentBytes) {
        const parsed = safe('json script', () => JSON.parse(text), undefined);
        if (parsed !== undefined && EXPERIMENTISH.test(text)) { addFragment(s.id || 'json-script', 'document', parsed); continue; }
      }
      const re = /["']?(experiments|treatments|features|flags)["']?\s*:\s*([[{])/g;
      let m;
      while ((m = re.exec(text)) && !outOfBudget()) {
        const start = m.index + m[0].length - 1;
        const end = matchBracket(text, start, LIMIT.scanBytes - scanned);
        if (end < 0) continue;
        const frag = text.slice(start, end + 1);
        const data = safe('fragment parse', () => JSON.parse(frag), undefined);
        if (data !== undefined) addFragment('inline-script', m[1], data);
        re.lastIndex = end + 1;
      }
    }
  }, undefined);

  // ---- DOM markers ----
  const dom = (cfg.domSelectors || []).filter((sel) => safe(`dom ${sel}`, () => !!d.querySelector(sel), false));

  // ---- click-time re-fetch of GET endpoints the page already called ----
  const refetched = [];
  const getPatterns = (cfg.getEndpoints || []).map((src) => new RegExp(src, 'i'));
  const buffered = new Set(safe('net urls', () => (Array.isArray(w.__EXPDET_NET__) ? w.__EXPDET_NET__.map((r) => r.url) : []), []));
  const targets = resources.filter((u) => !buffered.has(u) && getPatterns.some((p) => p.test(u))).slice(0, LIMIT.refetch);
  const phaseEnd = Date.now() + LIMIT.refetchPhaseMs;
  // Never trust the page's fetch to settle: race every step against the phase deadline.
  const deadline = (p) => new Promise((resolve, reject) => {
    const ms = Math.max(0, phaseEnd - Date.now());
    const timer = setTimeout(() => reject(new Error('timed out')), ms);
    Promise.resolve(p).then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
  for (const target of targets) {
    if (Date.now() >= phaseEnd) { errors.push('refetch: time budget reached'); break; }
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    try {
      const res = await deadline(w.fetch(target, { credentials: 'omit', signal: ctrl ? ctrl.signal : undefined }));
      const text = await deadline(res.text());
      if (text.length <= LIMIT.refetchBytes) {
        const body = JSON.parse(text);
        refetched.push({ url: target, body: jsonSafe(body, 6, LIMIT.refetchBytes) });
      }
    } catch (e) {
      if (ctrl) ctrl.abort();
      errors.push(`refetch: ${(e && e.message) || e}`);
    }
  }

  // ---- deep-scan buffer ----
  const net = safe('net buffer', () => (Array.isArray(w.__EXPDET_NET__) ? w.__EXPDET_NET__.map((r) => ({ url: r.url, method: r.method, body: jsonSafe(r.body, 6, LIMIT.refetchBytes) })) : null), null);

  return { url, host, ts: Date.now(), globals, globalKeys, vendorApi, resources, scripts, cookies, local, session,
    dataLayer, inline, dom, refetched, net, errors };
}
