// In-house experimentation detection: experiment-shaped, first-party data that no
// registry vendor accounts for. Detection is driven only by page signals, never by domain name.

import { humanize, isExperiment, displayVariant } from './classify.js';
import { isFirstParty, shortUrl } from './parsers.js';

const EXP_FIELD = /^(experiment|exp|test|ab|abtest)([_-]?(id|key|name))?$/i;
const VAR_FIELD = /^(variant|variation|treatment|bucket|group|arm|cohort)([_-]?(id|key|name))?$/i;
const EXP_ID_FIELDS = ['treatedExperiment', 'experimentId', 'experiment_id', 'treatmentId'];
const VARIANT_FIELDS = ['variant', 'variation', 'treatment', 'bucket', 'group', 'arm'];
const MAP_CONTAINER = /^(experiments?|treatments?|abtests?|exps?|assignments?)$/i;
const EXP_GLOBAL_NAME = /^_*(exp|experiment|ab|feature)s?(_|$)|experiments?_*$/i;
const TREATMENT_NAME = /treatment|variant|(^|[._])exp([._]|$)/i;
const IDENTIFIER = /^[A-Za-z][\w.-]{0,79}$/; // treatment names are identifiers, not file paths or URLs
const EXPOSURE_EVENT = /^(experiment[ _]viewed|experience_impression|exp_.+|experiment_impression|optimize\.activate)$/i;
const STORAGE_NAME = /(^|_)(exp|ab|bucket|variant)(_|$)/i;
const VISITOR_COOKIE = /(^|[_-])(visitor|vid|bucket|uid)$/i;
const THIRD_PARTY_COOKIE = /^(_ga|_gid|_gcl|_uet|_fb|amp_|_hj|_pin|_rdt|_tt|ajs_|mp_|_cs|_clck)/;
// Analytics queues: experiment data in them is an exposure, handled by the exposure path only.
const ANALYTICS_QUEUES = /^(dataLayer|digitalData|utag_data|_satellite|_paq|_hsq|_gaq|analytics|mixpanel|amplitude|heap|rudderanalytics|uetq|fbq|_fbq|ttq|pintrk|snaptr|rdt|criteo_q)$/;
const MAX_DEPTH = 6;
const MAX_ENTRIES = 500;

function parseJson(s) {
  if (typeof s !== 'string') return undefined;
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : undefined; } catch { return undefined; }
}

/** Walk a data structure and collect experiment/flag-shaped entries. */
function extractEntries(data, container, depth = 0, out = []) {
  if (depth > MAX_DEPTH || out.length >= MAX_ENTRIES || !data || typeof data !== 'object') return out;
  if (Array.isArray(data)) {
    for (const el of data) {
      if (!el || typeof el !== 'object' || Array.isArray(el)) continue;
      const flagKey = el.featureFlag ?? el.flag ?? ('value' in el ? (el.key ?? el.name) : undefined);
      if (flagKey !== undefined && 'value' in el) { out.push({ key: String(flagKey), value: el.value, container }); continue; }
      const ef = Object.keys(el).find((k) => EXP_FIELD.test(k));
      const vf = Object.keys(el).find((k) => VAR_FIELD.test(k));
      if (ef && vf && el[ef] !== undefined && el[ef] !== null && el[vf] !== undefined) {
        out.push({ key: String(el[ef]), variant: el[vf], experimentId: el.experimentId ?? el.experiment_id, container, pair: true });
        continue;
      }
      extractEntries(el, container, depth + 1, out);
    }
    return out;
  }
  const mapMode = MAP_CONTAINER.test(String(container || ''));
  for (const [k, v] of Object.entries(data)) {
    if (out.length >= MAX_ENTRIES) break;
    if (mapMode && (v === null || typeof v !== 'object')) { out.push({ key: k, value: v, container }); continue; }
    if (mapMode && v && typeof v === 'object' && !Array.isArray(v) && (VARIANT_FIELDS.some((f) => f in v) || EXP_ID_FIELDS.some((f) => f in v))) {
      out.push({ key: k, value: v, container });
      continue;
    }
    extractEntries(v, k, depth + 1, out);
  }
  return out;
}

function entryToItem(e) {
  if (e.pair) {
    const i = { key: e.key, name: humanize(e.key), type: 'experiment', variant: e.variant === null || e.variant === '' ? '' : displayVariant(e.variant) };
    if (e.experimentId !== undefined) i.experimentId = String(e.experimentId);
    return i;
  }
  const v = e.value;
  const isObj = v && typeof v === 'object' && !Array.isArray(v);
  const expId = isObj ? EXP_ID_FIELDS.map((f) => v[f]).find((x) => x !== undefined && x !== null && x !== '') : undefined;
  let variantVal = v;
  if (isObj) variantVal = [e.key, ...VARIANT_FIELDS].map((f) => v[f]).find((x) => x !== undefined);
  const i = {
    key: e.key, name: humanize(e.key),
    type: isExperiment(e.key, v, { container: e.container }) ? 'experiment' : 'flag',
    variant: isObj && variantVal === undefined ? '' : displayVariant(variantVal),
  };
  if (expId !== undefined) i.experimentId = String(expId);
  return i;
}

function itemsFrom(data, container, claimedItems) {
  const seen = new Set();
  return extractEntries(data, container).map(entryToItem)
    .filter((i) => !(claimedItems && claimedItems.has(i.key))) // a vendor SDK already explains it
    .filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)));
}

/** Strong = ≥2 experiment-shaped entries, or any entry carrying a concrete experiment ID. */
function isStrongSet(items) {
  return items.filter((i) => i.type === 'experiment').length >= 2 || items.some((i) => i.experimentId);
}

/** Experiments named but none carrying a variant: proof of a test program, not of who runs it. */
function isUnassignedList(items) {
  const exps = items.filter((i) => i.type === 'experiment');
  return exps.length > 0 && exps.every((i) => !i.variant);
}

function findTreatmentNames(value, path, depth = 0) {
  if (depth > 3 || !value || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    return value.some((x) => typeof x === 'string' && IDENTIFIER.test(x) && !/---|\.(js|css|json)$/i.test(x) && TREATMENT_NAME.test(x)) ? path : null;
  }
  for (const [k, v] of Object.entries(value)) {
    const hit = findTreatmentNames(v, `${path}.${k}`, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/**
 * @returns {{signals: Signal[], items: Item[]} | null}
 */
export function detectInhouse(raw, claimed) {
  const claims = { storage: new Set(), globals: new Set(), urls: new Set(), items: new Set(), ...(claimed || {}) };
  const pageHost = raw.host;
  const signals = [];
  const items = [];
  const best = new Map();
  const RANK = { strong: 3, medium: 2, weak: 1 };
  const add = (kind, strength, text, detail) => {
    const prev = best.get(kind);
    if (!prev || RANK[strength] > RANK[prev.strength]) best.set(kind, { kind, strength, text, detail });
  };
  const addItems = (list) => { for (const i of list) if (!items.some((x) => x.key === i.key)) items.push(i); };

  // Inline page data (always first-party).
  for (const frag of raw.inline || []) {
    const list = itemsFrom(frag.data, frag.container, claims.items);
    if (!list.some((i) => i.type === 'experiment')) continue;
    addItems(list);
    const detail = `inline script · "${frag.container}" (${list.length} entries)`;
    if (isUnassignedList(list)) add('inline', 'medium', 'Experiment names listed in the page, none assigned to this visitor', detail);
    else add('inline', isStrongSet(list) ? 'strong' : 'medium', 'Experiment assignments embedded in the page', detail);
  }

  // Page globals not claimed by a vendor.
  for (const [name, value] of Object.entries(raw.globals || {})) {
    if (claims.globals.has(name) || ANALYTICS_QUEUES.test(name) || !value || typeof value !== 'object') continue;
    const container = EXP_GLOBAL_NAME.test(name) ? name.replace(/^_+|_+$/g, '').toLowerCase() : name;
    const list = itemsFrom(value, container, claims.items);
    if (list.some((i) => i.type === 'experiment')) {
      addItems(list);
      const strong = isStrongSet(list) || EXP_GLOBAL_NAME.test(name);
      add('global', strong ? 'strong' : 'medium', 'Experiment data in a page variable', `window.${name}`);
      continue;
    }
    const path = findTreatmentNames(value, `window.${name}`);
    if (path) add('global', 'medium', 'Treatment names in a page variable', path);
  }

  // First-party network responses (deep scan).
  for (const r of raw.net || []) {
    if (!r || claims.urls.has(r.url) || !isFirstParty(r.url, pageHost)) continue;
    const list = itemsFrom(r.body, 'response', claims.items);
    if (!list.some((i) => i.type === 'experiment')) continue;
    addItems(list);
    add('network', isStrongSet(list) ? 'strong' : 'medium', 'Page asked its own server for experiment assignments', shortUrl(r.url));
  }

  // Exposure events pushed to analytics.
  for (const e of raw.dataLayer || []) {
    if (!e || typeof e !== 'object') continue;
    const expId = e.experiment_id ?? e.experimentId ?? e.exp_id ?? e.experiment ?? e.experiment_name;
    const variant = e.variant_id ?? e.variantId ?? e.variant ?? e.variation ?? e.variation_id ?? e.variationId ?? e.variant_name;
    if (expId === undefined || variant === undefined) continue;
    if (e.event !== undefined && !EXPOSURE_EVENT.test(String(e.event))) continue;
    if (claims.items.has(String(expId))) continue; // a vendor SDK already explains this exposure
    addItems([{ key: String(expId), name: humanize(expId), type: 'experiment', variant: displayVariant(variant) }]);
    add('exposure', 'medium', 'Exposures sent to analytics', `dataLayer event "${e.event || 'experiment'}"`);
  }

  // Storage / cookie names that hold structured experiment data.
  const named = [
    ...Object.entries(raw.local || {}).map(([k, v]) => ['localStorage', k, v]),
    ...Object.entries(raw.session || {}).map(([k, v]) => ['sessionStorage', k, v]),
    ...Object.entries(raw.cookies || {}).map(([k, v]) => ['cookie', k, safeDecode(v)]),
  ];
  for (const [where, k, v] of named) {
    if (claims.storage.has(k) || !STORAGE_NAME.test(k)) continue;
    const parsed = parseJson(v);
    if (!parsed) continue;
    const list = itemsFrom(parsed, 'experiments', claims.items);
    addItems(list);
    add('storage', 'medium', 'Experiment data stored in browser', `${where} · ${k}`);
  }

  // Weak: a first-party visitor / bucketing ID cookie with no experiment structure.
  if (!best.has('storage')) {
    const c = Object.keys(raw.cookies || {}).find((k) => !claims.storage.has(k) && !THIRD_PARTY_COOKIE.test(k) && VISITOR_COOKIE.test(k));
    if (c) add('storage', 'weak', 'First-party visitor ID cookie', `cookie · ${c}`);
  }

  for (const s of best.values()) signals.push(s);
  return signals.length ? { signals, items } : null;
}

function safeDecode(v) {
  try { return decodeURIComponent(String(v)); } catch { return String(v); }
}
