import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyze } from '../src/engine.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const builder = load('builder-raw.json');
const ebay = load('ebay-raw.json');
const stackIds = (r) => r.stack.flatMap((c) => c.tools.map((t) => t.id));
function raw(over = {}) {
  return { url: 'https://shop.example.com/', host: 'shop.example.com', ts: 0, globals: {}, globalKeys: [], vendorApi: {},
    resources: [], scripts: [], cookies: {}, local: {}, session: {}, dataLayer: [], inline: [], dom: [], refetched: [],
    net: null, errors: [], ...over };
}

test('builder.io report', () => {
  const r = analyze(builder);
  assert.equal(r.host, 'www.builder.io');
  assert.equal(r.verdict, 'vendor');
  assert.equal(r.headline.length, 1);
  assert.equal(r.headline[0].id, 'launchdarkly');
  assert.equal(r.headline[0].bars, 5);
  assert.equal(r.headline[0].label, 'Strong evidence');
  assert.equal(r.headline[0].how, 'Bundled inside their own app code, so it looks in-house.');
  assert.equal(r.checks.flags.status, 'found');
  assert.equal(r.checks.flags.platforms[0].name, 'LaunchDarkly');
  assert.equal(r.checks.web_ab.status, 'none');
  assert.equal(r.checks.product_exp.status, 'none');
  assert.equal(r.checks.inhouse.status, 'weak');
  assert.equal(r.counts.experiments, 8);
  assert.ok(r.counts.flags > 400);
  assert.deepEqual(r.stats.map((s) => s.label), ['flags live', 'experiments', 'vendor']);
  for (const id of ['ga', 'amplitude', 'segment', 'gtm', 'hubspot', 'onetrust']) assert.ok(stackIds(r).includes(id), id);
  assert.equal(r.stackCount, stackIds(r).length);
});

test('ebay report', () => {
  const r = analyze(ebay);
  assert.equal(r.verdict, 'inhouse');
  assert.equal(r.headline[0].id, 'inhouse');
  assert.equal(r.headline[0].name, 'An in-house platform');
  assert.equal(r.headline[0].bars, 4);
  assert.equal(r.headline[0].label, 'Strong evidence');
  assert.equal(r.checks.inhouse.status, 'found');
  for (const c of ['flags', 'web_ab', 'product_exp']) assert.equal(r.checks[c].status, 'none', c);
  assert.deepEqual(r.stats.map((s) => s.label), ['experiments', 'flag', 'vendors']); // eBay exposes 1 plain flag
  for (const id of ['tealium_iq', 'gtm', 'meta_pixel']) assert.ok(stackIds(r).includes(id), id);
});

test('mixed: vendor + in-house both in the headline', () => {
  const merged = { ...builder, inline: ebay.inline, globals: { ...builder.globals, GHpre: ebay.globals.GHpre } };
  const r = analyze(merged);
  assert.equal(r.verdict, 'mixed');
  assert.deepEqual(r.headline.map((c) => c.id), ['launchdarkly', 'inhouse']);
});

test('empty page', () => {
  const r = analyze(raw());
  assert.equal(r.verdict, 'none');
  assert.equal(r.headline.length, 0);
  for (const c of ['flags', 'web_ab', 'product_exp', 'inhouse']) assert.equal(r.checks[c].status, 'none');
  assert.equal(r.stats.length, 3);
  assert.deepEqual(r.stack.map((c) => c.category), ['Analytics', 'CDP', 'Tag manager', 'Session replay', 'Marketing', 'Consent']);
  assert.ok(r.stack.every((c) => c.tools.length === 0));
});

test('deep-scan hint when nothing found but first-party experiment-ish calls exist', () => {
  const r = analyze(raw({ resources: ['https://shop.example.com/api/exp/assign?u=1'] }), { deepScan: false });
  assert.equal(r.deepScanHint, true);
  assert.equal(analyze(raw({ resources: ['https://shop.example.com/api/exp/assign'] }), { deepScan: true }).deepScanHint, false);
  assert.equal(analyze(raw({ resources: ['https://cdn.other.com/exp/x'] })).deepScanHint, false);
});

test('vendor below the gate shows as weak in its row, not in headline', () => {
  const r = analyze(raw({ globalKeys: ['mutiny'] }));
  assert.equal(r.headline.length, 0);
  assert.equal(r.checks.web_ab.status, 'weak');
});

test('resolved product decides the rows (Optimizely FX → flags + product exp, not web A/B)', () => {
  const r = analyze(raw({
    resources: ['https://cdn.optimizely.com/datafiles/AbC.json'],
    refetched: [{ url: 'https://cdn.optimizely.com/datafiles/AbC.json', body: { experiments: [{ id: '5', key: 'search_v2' }] } }],
  }));
  assert.equal(r.checks.flags.status, 'found');
  assert.equal(r.checks.web_ab.status, 'none');
  assert.equal(r.checks.flags.platforms[0].product, 'Optimizely Feature Experimentation');
});
