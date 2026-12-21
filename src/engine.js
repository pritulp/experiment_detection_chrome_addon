// analyze(raw) → Report: everything the summary and evidence screens render.

import { STACK, STACK_CATEGORIES } from './registry.js';
import { matchVendors, claimedKeys, isFirstParty } from './parsers.js';
import { detectInhouse } from './inhouse.js';
import { scoreSignals, barsFor, labelFor, passesGate } from './score.js';

/** @typedef {'network'|'storage'|'global'|'code'|'inline'|'exposure'|'dom'} SignalKind */
/** @typedef {'strong'|'medium'|'weak'} Strength */
/** @typedef {{kind:SignalKind, strength:Strength, text:string, detail:string}} Signal */
/** @typedef {{key:string, name:string, type:'experiment'|'flag', variant:string, experimentId?:string}} Item */
/** @typedef {'flags'|'web_ab'|'product_exp'} Category */
/** @typedef {{id:string, name:string, mono:string, color:string, kind:'vendor'|'inhouse', categories:Category[],
 *   product?:string, signals:Signal[], items:Item[], score:number, bars:number, label:string, how:string}} Platform */
/** @typedef {{status:'found'|'weak'|'none', platforms:{id:string,name:string,product?:string,mono:string,color:string,bars:number}[]}} CheckRow */
/** @typedef {{host:string, verdict:'vendor'|'inhouse'|'mixed'|'none', headline:Platform[], platforms:Platform[],
 *   checks:{flags:CheckRow, web_ab:CheckRow, product_exp:CheckRow, inhouse:CheckRow}, stats:{n:number,label:string}[],
 *   counts:{experiments:number, flags:number}, stack:{category:string, tools:{id:string,name:string,mono:string,color:string}[]}[],
 *   stackCount:number, deepScanHint:boolean}} Report */

const INHOUSE = { id: 'inhouse', name: 'An in-house platform', mono: 'IH', color: '#7c3aed' };
const EXPERIMENTISH_PATH = /\/(exp|experiments?|ab|abtests?|flags?|features?|variants?|buckets?|assign(ments?)?|config|toggles?)(\/|\?|$|[-_.])/i;

function hasAssignedExperiment(items) {
  return items.some((i) => i.type === 'experiment' && i.variant);
}

function finish(c) {
  c.score = scoreSignals(c.signals, hasAssignedExperiment(c.items));
  c.bars = barsFor(c.score);
  c.label = labelFor(c.bars);
  return c;
}

function howFor(c) {
  if (c.kind === 'inhouse') return 'Their own experiment assignments are served from the site itself, with no third-party SDK.';
  if (c.signals.some((s) => s.kind === 'code' && s.text === 'SDK bundled into their own code')) {
    return 'Bundled inside their own app code, so it looks in-house.';
  }
  return 'Loaded as a third-party script on the page.';
}

const expCount = (c) => c.items.filter((i) => i.type === 'experiment').length;
const plural = (n, one, many) => (n === 1 ? one : many);

function detectStack(raw) {
  const globalNames = new Set([...(raw.globalKeys || []), ...Object.keys(raw.globals || {})]);
  const urls = [...(raw.scripts || []), ...(raw.resources || [])];
  const cookieNames = Object.keys(raw.cookies || {});
  const found = STACK.filter((t) => t.globals.some((g) => globalNames.has(g))
    || urls.some((u) => t.scripts.some((re) => re.test(u)))
    || cookieNames.some((n) => t.cookies.some((re) => re.test(n))));
  return STACK_CATEGORIES.map((category) => ({
    category,
    tools: found.filter((t) => t.category === category).map(({ id, name, mono, color }) => ({ id, name, mono, color })),
  }));
}

/**
 * @param {object} raw RawSignals from collect()
 * @param {{deepScan?: boolean}} [opts]
 * @returns {Report}
 */
export function analyze(raw, opts = {}) {
  const matches = matchVendors(raw);
  const platforms = matches.map((m) => finish({
    id: m.vendor.id, name: m.vendor.name, mono: m.vendor.mono, color: m.vendor.color, kind: 'vendor',
    categories: m.productCategories || m.vendor.categories, product: m.product,
    signals: m.signals.map(({ kind, strength, text, detail }) => ({ kind, strength, text, detail })),
    items: m.items,
  }));
  const inhouse = detectInhouse(raw, claimedKeys(matches));
  if (inhouse) platforms.push(finish({ ...INHOUSE, kind: 'inhouse', categories: [], signals: inhouse.signals, items: inhouse.items }));
  platforms.forEach((c) => { c.how = howFor(c); });
  platforms.sort((a, b) => b.score - a.score || expCount(b) - expCount(a));

  const passing = platforms.filter(passesGate);
  const headline = passing.slice(0, 2);
  const hasVendor = headline.some((c) => c.kind === 'vendor');
  const hasInhouse = headline.some((c) => c.kind === 'inhouse');
  const verdict = hasVendor && hasInhouse ? 'mixed' : hasVendor ? 'vendor' : hasInhouse ? 'inhouse' : 'none';

  const row = (list) => {
    const status = list.some(passesGate) ? 'found' : list.length ? 'weak' : 'none';
    const shown = status === 'found' ? list.filter(passesGate) : list;
    return { status, platforms: shown.map(({ id, name, product, mono, color, bars }) => ({ id, name, product, mono, color, bars })) };
  };
  const vendors = platforms.filter((c) => c.kind === 'vendor');
  const checks = {
    flags: row(vendors.filter((c) => c.categories.includes('flags'))),
    web_ab: row(vendors.filter((c) => c.categories.includes('web_ab'))),
    product_exp: row(vendors.filter((c) => c.categories.includes('product_exp'))),
    inhouse: row(platforms.filter((c) => c.kind === 'inhouse')),
  };

  const counts = {
    experiments: platforms.reduce((n, c) => n + expCount(c), 0),
    flags: platforms.reduce((n, c) => n + c.items.filter((i) => i.type === 'flag').length, 0),
  };
  const vendorCount = passing.filter((c) => c.kind === 'vendor').length;
  const stack = detectStack(raw);
  const stackCount = stack.reduce((n, c) => n + c.tools.length, 0);
  let stats;
  if (verdict === 'vendor' || verdict === 'mixed') {
    stats = [{ n: counts.flags, label: 'flags live' }, { n: counts.experiments, label: plural(counts.experiments, 'experiment', 'experiments') },
      { n: vendorCount, label: plural(vendorCount, 'vendor', 'vendors') }];
  } else if (verdict === 'inhouse') {
    stats = [{ n: counts.experiments, label: plural(counts.experiments, 'experiment', 'experiments') },
      { n: counts.flags, label: plural(counts.flags, 'flag', 'flags') }, { n: vendorCount, label: plural(vendorCount, 'vendor', 'vendors') }];
  } else {
    stats = [{ n: stackCount, label: plural(stackCount, 'stack tool', 'stack tools') }, { n: vendorCount, label: plural(vendorCount, 'vendor', 'vendors') },
      { n: counts.experiments, label: plural(counts.experiments, 'experiment', 'experiments') }];
  }

  const deepScanHint = !opts.deepScan && headline.length === 0
    && (raw.resources || []).some((u) => isFirstParty(u, raw.host) && EXPERIMENTISH_PATH.test(safePath(u)));

  return { host: raw.host, verdict, headline, platforms, checks, stats, counts, stack, stackCount, deepScanHint };
}

function safePath(u) {
  try { const x = new URL(u); return x.pathname + x.search; } catch { return ''; }
}
