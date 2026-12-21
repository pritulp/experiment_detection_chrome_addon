// Vendor attribution: RawSignals → which registry vendors are on the page, why, and what they run.

import { VENDORS } from './registry.js';
import { humanize, isExperiment, displayVariant } from './classify.js';

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu', 'ne', 'or']);

/** "www.shop.example.co.uk" → "example.co.uk" (good enough for first-party checks). */
export function registrableDomain(host) {
  const parts = String(host || '').toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return parts.join('.');
  const tld = parts[parts.length - 1];
  const sld = parts[parts.length - 2];
  const n = tld.length === 2 && SECOND_LEVEL.has(sld) ? 3 : 2;
  return parts.slice(-n).join('.');
}

export function hostOf(url) {
  try { return new URL(url).hostname; } catch { return ''; }
}

export function isFirstParty(url, pageHost) {
  const h = hostOf(url);
  return !!h && registrableDomain(h) === registrableDomain(pageHost);
}

export function shortUrl(url) {
  try {
    const u = new URL(url);
    const s = u.hostname + u.pathname;
    return s.length > 60 ? `${s.slice(0, 57)}…` : s;
  } catch { return String(url).slice(0, 60); }
}

function parseJson(s) {
  if (typeof s !== 'string') return s;
  try { return JSON.parse(s); } catch { return undefined; }
}

const uniq = (arr) => [...new Set(arr)];
const item = (key, name, type, variant, experimentId) => {
  const i = { key: String(key), name: name ? String(name) : humanize(key), type, variant: variant || '' };
  if (experimentId !== undefined && experimentId !== null && experimentId !== '') i.experimentId = String(experimentId);
  return i;
};
const dedupe = (items) => {
  const seen = new Set();
  return items.filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
};

/** Bodies of refetched / deep-scanned responses whose URL hits one of this vendor's endpoints. */
function bodiesFor(raw, vendor) {
  const responses = [...(raw.refetched || []), ...(raw.net || [])];
  return responses.filter((r) => vendor.endpoints.some((e) => e.match.test(r.url))).map((r) => r.body).filter(Boolean);
}

// ---------- per-vendor item extractors ----------

export const PARSERS = {
  launchdarkly_evalx(raw, v) {
    const items = [];
    for (const body of bodiesFor(raw, v)) {
      for (const [key, f] of Object.entries(body)) {
        if (!f || typeof f !== 'object') continue;
        items.push(item(key, null, isExperiment(key, f.value) ? 'experiment' : 'flag', displayVariant(f.value, f.variation)));
      }
    }
    return dedupe(items);
  },

  statsig(raw, v) {
    const sources = [];
    if (raw.vendorApi && raw.vendorApi.statsig) sources.push(raw.vendorApi.statsig);
    sources.push(...bodiesFor(raw, v));
    for (const [k, val] of Object.entries(raw.local || {})) {
      if (!/^statsig\.cached\.evaluations/.test(k)) continue;
      const outer = parseJson(val);
      const inner = outer && (parseJson(outer.data) || outer);
      if (inner) sources.push(inner);
    }
    const items = [];
    const list = (x) => (Array.isArray(x) ? x : Object.entries(x || {}).map(([k, o]) => ({ ...o, name: o.name || k })));
    // Statsig v3 sends djb2-hashed names to the browser; the readable name is not available client-side.
    const label = (n) => (/^\d+$/.test(String(n)) ? 'Name hidden (hashed by Statsig)' : null);
    for (const src of sources) {
      for (const c of list(src.dynamic_configs)) {
        const exp = !!(c.is_experiment_active || c.is_user_in_experiment || c.group_name);
        items.push(item(c.name, label(c.name), exp ? 'experiment' : 'flag', exp ? displayVariant(undefined, undefined, c.group_name) : displayVariant(c.value)));
      }
      for (const g of list(src.feature_gates)) items.push(item(g.name, label(g.name), isExperiment(g.name, g.value) ? 'experiment' : 'flag', displayVariant(g.value)));
    }
    return dedupe(items);
  },

  optimizely(raw, v) {
    const items = [];
    const api = raw.vendorApi && raw.vendorApi.optimizely;
    if (api) {
      for (const id of api.active || []) {
        const exp = (api.experiments || {})[id] || {};
        const vm = (api.variationMap || {})[id] || {};
        const varName = vm.name || (exp.variations || {})[vm.id];
        items.push(item(id, exp.name || `Experiment ${id}`, 'experiment', displayVariant(undefined, undefined, varName), id));
      }
    }
    for (const body of bodiesFor(raw, v)) {
      for (const e of body.experiments || []) items.push(item(e.key, null, 'experiment', '', e.id));
      for (const f of body.featureFlags || []) items.push(item(f.key, null, isExperiment(f.key) ? 'experiment' : 'flag', ''));
    }
    return dedupe(items);
  },

  vwo(raw) {
    const items = [];
    const api = (raw.vendorApi && raw.vendorApi.vwo) || {};
    for (const [id, e] of Object.entries(api)) {
      const cc = e.combination_chosen;
      const name = (e.comb_n || {})[cc];
      items.push(item(id, e.name || `Test ${id}`, 'experiment', name ? displayVariant(undefined, undefined, name) : (cc ? `Variation ${cc}` : ''), id));
    }
    for (const [cookie, val] of Object.entries(raw.cookies || {})) {
      const m = /^_vis_opt_exp_(\d+)_combi$/.exec(cookie);
      if (m && !api[m[1]]) items.push(item(m[1], `Test ${m[1]}`, 'experiment', /^\d+$/.test(val) ? `Variation ${val}` : '', m[1]));
    }
    return dedupe(items);
  },

  kameleoon(raw) {
    const list = (raw.vendorApi && raw.vendorApi.kameleoon) || [];
    return dedupe(list.map((e) => item(e.id, e.name, 'experiment', e.variation ? displayVariant(undefined, undefined, e.variation.name) : '', e.id)));
  },

  abtasty(raw) {
    const tests = (raw.vendorApi && raw.vendorApi.abtasty) || {};
    if (tests.__history) {
      return dedupe(Object.entries(tests.__history).map(([id, vid]) => item(id, `Campaign ${id}`, 'experiment', vid ? `Variation ${vid}` : '', id)));
    }
    return dedupe(Object.entries(tests).map(([id, t]) => item(id, t.name || `Test ${id}`, 'experiment',
      t.variationName ? displayVariant(undefined, undefined, t.variationName) : (t.variationID ? `Variation ${t.variationID}` : ''), id)));
  },

  posthog(raw, v) {
    const flags = {};
    // posthog-js persistence blob (localStorage ph_<token>_posthog): $enabled_feature_flags = {key: variant|true}.
    for (const [k, val] of Object.entries(raw.local || {})) {
      if (!/^ph_.*_posthog$/.test(k)) continue;
      const blob = parseJson(val);
      if (!blob) continue;
      if (blob.$enabled_feature_flags && typeof blob.$enabled_feature_flags === 'object') Object.assign(flags, blob.$enabled_feature_flags);
      // Newer posthog-js only records which flags the page asked for: {key: [value, ...]}.
      for (const [fk, seen] of Object.entries(blob.$flag_call_reported || {})) {
        if (fk in flags) continue;
        const first = Array.isArray(seen) ? seen.find((x) => x !== 'undefined' && x !== undefined) : undefined;
        flags[fk] = first === undefined ? null : first;
      }
    }
    Object.assign(flags, (raw.vendorApi && raw.vendorApi.posthog) || {});
    for (const body of bodiesFor(raw, v)) {
      Object.assign(flags, body.featureFlags || {});
      for (const [k, f] of Object.entries(body.flags || {})) flags[k] = f && (f.variant || f.enabled);
    }
    return dedupe(Object.entries(flags).map(([k, val]) => item(k, null, isExperiment(k, val) ? 'experiment' : 'flag', val === null ? '' : displayVariant(val))));
  },

  growthbook(raw, v) {
    const api = (raw.vendorApi && raw.vendorApi.growthbook) || {};
    const items = [];
    for (const [k, r] of Object.entries(api.results || {})) {
      items.push(item(k, null, r.inExperiment || isExperiment(k) ? 'experiment' : 'flag', displayVariant(r.value, r.variationId)));
    }
    for (const k of api.features || []) items.push(item(k, null, isExperiment(k) ? 'experiment' : 'flag', ''));
    for (const body of bodiesFor(raw, v)) {
      for (const [k, f] of Object.entries(body.features || {})) {
        const exp = (f.rules || []).some((r) => r.variations) || isExperiment(k);
        items.push(item(k, null, exp ? 'experiment' : 'flag', ''));
      }
    }
    return dedupe(items);
  },

  eppo(raw, v) {
    const items = [];
    for (const body of bodiesFor(raw, v)) {
      for (const k of Object.keys(body.flags || {})) items.push(item(k, null, isExperiment(k) ? 'experiment' : 'flag', ''));
    }
    return dedupe(items);
  },

  split(raw, v) {
    const items = [];
    for (const body of bodiesFor(raw, v)) {
      const splits = (body.ff && body.ff.d) || body.splits || [];
      for (const s of splits) if (s && s.name) items.push(item(s.name, null, isExperiment(s.name) ? 'experiment' : 'flag', ''));
    }
    for (const k of Object.keys(raw.local || {})) {
      const m = /^SPLITIO\.split\.(.+)$/.exec(k);
      if (m) items.push(item(m[1], null, isExperiment(m[1]) ? 'experiment' : 'flag', ''));
    }
    return dedupe(items);
  },

  adobe_target(raw) {
    const meta = (raw.vendorApi && raw.vendorApi.adobe_target && raw.vendorApi.adobe_target.meta) || [];
    return dedupe((Array.isArray(meta) ? meta : []).map((m) => item(m.CampaignId || m.CampaignName, m.CampaignName, 'experiment',
      displayVariant(undefined, undefined, m.RecipeName || m.ExperienceName), m.CampaignId)));
  },

  dynamic_yield(raw) {
    const camps = (raw.vendorApi && raw.vendorApi.dynamic_yield) || {};
    return dedupe(Object.entries(camps).map(([id, c]) => item(id, c.name || `Campaign ${id}`, 'experiment',
      c.variations && c.variations[0] ? displayVariant(undefined, undefined, c.variations[0].name) : '', id)));
  },

  amplitude_experiment(raw, v) {
    const items = [];
    for (const body of bodiesFor(raw, v)) {
      for (const [k, f] of Object.entries(body)) {
        if (!f || typeof f !== 'object') continue;
        items.push(item(k, null, isExperiment(k) || (f.key && !/^(on|off|true|false)$/.test(f.key)) ? 'experiment' : 'flag', displayVariant(undefined, undefined, f.key)));
      }
    }
    return dedupe(items);
  },
};

// ---------- matching ----------

function resolveProduct(vendor, signals) {
  if (!vendor.products || !vendor.products.length) return null;
  const hits = vendor.products.filter((p) => p.hints.some((h) => signals.some((s) => h.test(s.match))));
  return hits.length === 1 ? hits[0] : null;
}

/** @returns {{vendor, signals, items, product?: string, productCategories?: string[], claims}[]} */
export function matchVendors(raw) {
  const pageHost = raw.host || hostOf(raw.url);
  const netUrls = [...(raw.refetched || []), ...(raw.net || [])].map((r) => r.url);
  const urls = uniq([...(raw.resources || []), ...(raw.scripts || []), ...netUrls]);
  const jsUrls = uniq([...(raw.scripts || []), ...(raw.resources || []).filter((u) => /\.js(\?|$)/i.test(u))]);
  const globalNames = new Set([...(raw.globalKeys || []), ...Object.keys(raw.globals || {})]);
  const storageKeys = [
    ...Object.keys(raw.local || {}).map((k) => ['localStorage', k]),
    ...Object.keys(raw.session || {}).map((k) => ['sessionStorage', k]),
  ];
  const results = [];

  for (const v of VENDORS) {
    const signals = [];
    const claims = { storage: new Set(), globals: new Set(), urls: new Set(), items: new Set() };
    const add = (kind, strength, text, detail, match) => signals.push({ kind, strength, text, detail, match: String(match) });

    // Network: the page called this vendor's API.
    const epUrls = urls.filter((u) => v.endpoints.some((e) => e.match.test(u)));
    epUrls.forEach((u) => claims.urls.add(u));
    if (epUrls.length) {
      const flagsEp = epUrls.find((u) => v.endpoints.some((e) => e.parser && e.match.test(u)));
      const u = flagsEp || epUrls[0];
      add('network', 'strong', flagsEp ? `Page fetched flags from ${v.name}` : `Page sent data to ${v.name}`, shortUrl(u), u);
    }

    // Storage + cookies.
    for (const [where, k] of storageKeys) {
      if (!v.storage.some((re) => re.test(k))) continue;
      claims.storage.add(k);
      if (!signals.some((s) => s.kind === 'storage')) {
        const what = /anon|visitor|user|uuid/i.test(k) ? 'visitor ID' : 'data';
        add('storage', 'strong', `${v.name} ${what} stored in browser`, `${where} · ${k}`, k);
      }
    }
    for (const name of Object.keys(raw.cookies || {})) {
      if (!v.cookies.some((re) => re.test(name))) continue;
      claims.storage.add(name);
      if (!signals.some((s) => s.kind === 'storage')) add('storage', 'strong', `${v.name} cookie set in browser`, `cookie · ${name}`, name);
    }

    // Globals / live SDK.
    const g = v.globals.find((name) => globalNames.has(name));
    if (g || (raw.vendorApi && raw.vendorApi[v.id])) {
      v.globals.filter((name) => globalNames.has(name)).forEach((name) => claims.globals.add(name));
      // Tier-2 globals are often generic words (window.mutiny, window.convert): weak on their own.
      add('global', v.tier === 1 ? 'strong' : 'weak', `${v.name} SDK running on the page`, g ? `window.${g}` : 'SDK API', g || v.id);
    }

    // Script code.
    const js = jsUrls.find((u) => !claims.urls.has(u) && v.scripts.some((re) => re.test(u)));
    if (js) {
      claims.urls.add(js);
      if (isFirstParty(js, pageHost)) add('code', 'medium', 'SDK bundled into their own code', shortUrl(js), js);
      else add('code', 'medium', `Loads ${v.name}'s script`, shortUrl(js), js);
    }

    // DOM markers.
    const marker = (raw.dom || []).find((sel) => v.dom.includes(sel));
    if (marker) add('dom', 'medium', `${v.name} page markers present`, marker, marker);

    if (!signals.length) continue;
    const product = resolveProduct(v, signals);
    const parser = v.parser && PARSERS[v.parser];
    const items = parser ? parser(raw, v) : [];
    items.forEach((i) => claims.items.add(i.key));
    results.push({ vendor: v, signals, items, product: product ? product.name : undefined,
      productCategories: product ? product.categories : undefined, claims });
  }
  return results;
}

/** Everything vendors already explain, so in-house detection never double-counts it. */
export function claimedKeys(matches) {
  const out = { storage: new Set(), globals: new Set(), urls: new Set(), items: new Set() };
  for (const m of matches) {
    m.claims.items.forEach((k) => out.items.add(k));
    m.claims.storage.forEach((k) => out.storage.add(k));
    m.claims.globals.forEach((k) => out.globals.add(k));
    m.claims.urls.forEach((k) => out.urls.add(k));
  }
  return out;
}
