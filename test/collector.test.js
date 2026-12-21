import test from 'node:test';
import assert from 'node:assert/strict';
import { collect } from '../src/collector.js';
import { buildCollectorConfig } from '../src/registry.js';
import { makeWindow, withWindow } from './helpers/fake-page.js';

const cfg = buildCollectorConfig();
const EBAY_EXPERIMENTS = [
  { featureFlag: 'EP_ELEVATED_TRAITS', value: true },
  { featureFlag: 'homepage.EagerPagination', value: {} },
  { featureFlag: 'live.eventCcuPollingRefresh', value: {} },
  { featureFlag: 'live.tileRedesignSellerAndChannel',
    value: { poolName: 'discoveryplatformweb', treatedExperiment: '348238', 'live.tileRedesignSellerAndChannel': 0 } },
];

test('collect finds eBay-style experiments array in inline script', async () => {
  const text = `window.$x = {"modules":{"a":1},"experiments":${JSON.stringify(EBAY_EXPERIMENTS)},"features":{"enableAnimations":false}};`;
  const win = makeWindow({ href: 'https://www.ebay.com/', scripts: [{ text }] });
  const raw = await withWindow(win, () => collect(cfg));
  const exp = raw.inline.find((f) => f.container === 'experiments');
  assert.ok(exp, 'experiments fragment found');
  assert.equal(exp.data[3].value.treatedExperiment, '348238');
  assert.equal(raw.host, 'www.ebay.com');
});

test('collect caps inline JSON at 20 fragments and 200 KB each', async () => {
  const big = Array.from({ length: 1500 }, (_, i) => ({ key: `exp_${i}`, variant: 'control_padding_text' }));
  const scripts = Array.from({ length: 30 }, () => ({ text: `var c = {"experiments":${JSON.stringify(big)}};` }));
  const huge = { text: `var h = {"experiments":[${'"x",'.repeat(80000)}"y"]};` }; // > 200 KB fragment
  const win = makeWindow({ scripts: [huge, ...scripts] });
  const t = Date.now();
  const raw = await withWindow(win, () => collect(cfg));
  assert.ok(Date.now() - t < 1500, 'finishes quickly');
  assert.equal(raw.inline.length, 20);
  for (const f of raw.inline) assert.ok(JSON.stringify(f.data).length <= 200 * 1024);
});

test('collect survives throwing storage and globals', async () => {
  const win = makeWindow({ cookie: 'a=1; b=2' });
  Object.defineProperty(win, 'localStorage', { get() { throw new Error('SecurityError'); }, enumerable: true });
  Object.defineProperty(win, 'experimentConfig', { get() { throw new Error('boom'); }, enumerable: true });
  const raw = await withWindow(win, () => collect(cfg));
  assert.deepEqual(raw.local, {});
  assert.ok(raw.errors.length > 0);
  assert.deepEqual(raw.cookies, { a: '1', b: '2' });
  for (const k of ['url', 'host', 'globals', 'globalKeys', 'vendorApi', 'resources', 'scripts', 'session', 'dataLayer', 'inline', 'dom', 'refetched']) {
    assert.ok(k in raw, k);
  }
});

test('collect re-fetches only GET endpoints already in resources', async () => {
  const calls = [];
  const evalx = 'https://app.launchdarkly.com/sdk/evalx/615353df27e723246ce15b07/contexts/eyJ';
  const fetch = async (url) => { calls.push(url); return { ok: true, text: async () => '{"flag-a":{"value":true,"variation":0}}' }; };
  const win = makeWindow({ resources: [evalx, 'https://cdn.example.com/app.js'], fetch });
  const raw = await withWindow(win, () => collect(cfg));
  assert.deepEqual(calls, [evalx]);
  assert.equal(raw.refetched.length, 1);
  assert.equal(raw.refetched[0].body['flag-a'].variation, 0);
});

test('collect reads registry globals and experiment-ish globals as JSON-safe data', async () => {
  const win = makeWindow({ globals: {
    GHpre: { ghxc: ['aceltreatment1', 'search.ebayLiveAutoSuggestions'], userAuth: false },
    fbq: function fbq() {},
    unrelated: { hello: 'world' },
  } });
  const raw = await withWindow(win, () => collect(cfg));
  assert.deepEqual(raw.globals.GHpre.ghxc, ['aceltreatment1', 'search.ebayLiveAutoSuggestions']);
  assert.equal(raw.globals.fbq, '[function]');
  assert.ok(!('unrelated' in raw.globals));
  assert.ok(raw.globalKeys.includes('unrelated'));
  assert.doesNotThrow(() => JSON.stringify(raw));
});

test('collect keeps large SDK cache values in storage (up to 256 KB)', async () => {
  const big = 'x'.repeat(100 * 1024);
  const win = makeWindow({ local: { 'statsig.cached.evaluations.1': big, 'other_key': big } });
  const raw = await withWindow(win, () => collect(cfg));
  assert.equal(raw.local['statsig.cached.evaluations.1'].length, big.length);
  assert.equal(raw.local.other_key.length, 4096);
});

// ---------- final-review fixes ----------

test('collect: inline scan is time-bounded on pathological unbalanced scripts', async () => {
  const chunk = `flags:{a:'x` + ' '.repeat(40);
  const text = chunk.repeat(Math.floor(300000 / chunk.length));
  const t = Date.now();
  await withWindow(makeWindow({ scripts: [{ text }] }), () => collect(cfg));
  assert.ok(Date.now() - t < 900, `took ${Date.now() - t} ms`);
});

test('collect: globals pass is time-bounded', async () => {
  const globals = {};
  for (let i = 0; i < 3000; i++) { const o = {}; for (let j = 0; j < 300; j++) o['k' + j] = 'v'.repeat(60); globals['g' + i] = o; }
  const t = Date.now();
  await withWindow(makeWindow({ globals }), () => collect(cfg));
  assert.ok(Date.now() - t < 700, `took ${Date.now() - t} ms`);
});

test('collect: a never-settling page fetch cannot hang the scan', async () => {
  const win = makeWindow({ resources: ['https://app.launchdarkly.com/sdk/evalx/x/contexts/abc'], fetch: () => new Promise(() => {}) });
  const t = Date.now();
  const raw = await withWindow(win, () => collect(cfg));
  assert.ok(Date.now() - t < 2500, `took ${Date.now() - t} ms`);
  assert.ok(raw.errors.some((e) => /refetch/.test(e)));
});

test('collect: a response body that never finishes cannot hang the scan', async () => {
  const fetch = async () => ({ ok: true, text: () => new Promise(() => {}) });
  const win = makeWindow({ resources: ['https://app.launchdarkly.com/sdk/evalx/x/contexts/abc'], fetch });
  const t = Date.now();
  await withWindow(win, () => collect(cfg));
  assert.ok(Date.now() - t < 2500, `took ${Date.now() - t} ms`);
});

test('collect: one oversized inline script does not stop scanning the rest', async () => {
  const huge = { text: 'x'.repeat(5.5 * 1024 * 1024) };
  const small = { text: `var c = {"experiments":[{"experiment":"a","variant":"b"}]};` };
  const raw = await withWindow(makeWindow({ scripts: [huge, small] }), () => collect(cfg));
  assert.equal(raw.inline.length, 1);
});

test('collect: skips re-fetching a URL the deep-scan buffer already holds', async () => {
  const url = 'https://app.launchdarkly.com/sdk/evalx/x/contexts/abc';
  const calls = [];
  const win = makeWindow({ resources: [url], fetch: async (u) => { calls.push(u); return { ok: true, text: async () => '{}' }; } });
  win.__EXPDET_NET__ = [{ url, method: 'GET', body: { a: { value: true, variation: 0 } } }];
  await withWindow(win, () => collect(cfg));
  assert.deepEqual(calls, []);
});
