import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyze } from '../src/engine.js';
import { renderSummary } from '../src/ui/summary.js';
import { renderEvidence } from '../src/ui/evidence.js';
import { esc, bars } from '../src/ui/dom.js';
import { isScannable } from '../popup.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const builder = analyze(load('builder-raw.json'));
const ebay = analyze(load('ebay-raw.json'));
const state = { deepScan: false, needsReload: false, scannedAt: Date.now() };
const hero = (html) => html.slice(html.indexOf('<section class="hero'), html.indexOf('</section>'));

test('esc escapes HTML metacharacters', () => {
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});

test('bars renders 5 bars with n on', () => {
  const html = bars(3, 'sm');
  assert.equal((html.match(/class="bar[ "]/g) || []).length, 5);
  assert.equal((html.match(/class="bar on/g) || []).length, 3);
});

test('renderSummary escapes page strings', () => {
  const evil = JSON.parse(JSON.stringify(builder));
  evil.host = '"><script>alert(1)</script>';
  evil.headline[0].items[0].key = '<img src=x onerror=alert(1)>';
  evil.stack[0].tools.push({ id: 'x', name: '<img src=x onerror=alert(1)>', mono: '<b>', color: 'red;background:url(x)' });
  const html = renderSummary(evil, state) + renderEvidence(evil, evil.headline[0].id, 'flags', true);
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('url(x)'));
});

test('renderSummary builder.io', () => {
  const html = renderSummary(builder, state);
  for (const s of ['EXPERIMENTATION ON THIS SITE', 'LaunchDarkly', 'Strong evidence', 'Feature flags / gating', 'Web A/B testing',
    'Product experimentation', 'In-house tooling', 'None seen', 'Marketing &amp; analytics stack', 'See evidence', 'Deep scan',
    'Pritul Patel']) {
    assert.ok(html.includes(s), s);
  }
  assert.equal((hero(html).match(/class="bar on/g) || []).length, 5);
  assert.ok(!/Sigma Squared|©/.test(html), 'no copyright line in the footer');
});

test('renderSummary none verdict and deep-scan hint', () => {
  const r = analyze({ url: 'https://a.example.com/', host: 'a.example.com', globals: {}, globalKeys: [], vendorApi: {},
    resources: ['https://a.example.com/api/flags'], scripts: [], cookies: {}, local: {}, session: {}, dataLayer: [],
    inline: [], dom: [], refetched: [], net: null, errors: [] });
  const html = renderSummary(r, state);
  assert.ok(html.includes('No experimentation detected'));
  assert.ok(html.includes('Deep scan would catch more here.'));
});

test('renderSummary shows reload banner when deep scan needs a reload', () => {
  assert.ok(renderSummary(builder, { ...state, deepScan: true, needsReload: true }).includes('Reload this page to deep-scan it'));
});

test('renderEvidence ebay', () => {
  const html = renderEvidence(ebay, 'inhouse', 'experiments', false);
  for (const s of ['How we know', "What they're running", '348238', 'Live tile redesign seller and channel', '‹ Back']) {
    assert.ok(html.includes(s), s);
  }
});

test('renderEvidence builder.io shows 5 then "Show N more", search above 20', () => {
  const html = renderEvidence(builder, 'launchdarkly', 'flags', false);
  assert.ok(/Show \d+ more/.test(html));
  assert.ok(html.includes('class="search"'));
  assert.ok(html.includes('Experiments 8'));
});

test('isScannable', () => {
  for (const u of ['chrome://extensions', 'https://chromewebstore.google.com/detail/x', 'https://chrome.google.com/webstore/x',
    'view-source:https://a.com', 'about:blank', 'edge://settings', 'https://a.com/file.pdf', 'file:///Users/x/a.html', '']) {
    assert.equal(isScannable(u), false, u);
  }
  assert.equal(isScannable('https://www.ebay.com/'), true);
  assert.equal(isScannable('http://localhost:3000/'), true);
});

test('withTimeout rejects a promise that takes too long', async () => {
  const { withTimeout } = await import('../popup.js');
  await assert.rejects(withTimeout(new Promise(() => {}), 50, 'scan timed out'), /scan timed out/);
  assert.equal(await withTimeout(Promise.resolve(7), 50, 'x'), 7);
});

test('renderEvidence: several platforms → a labeled tab bar, current tab selected', () => {
  const html = renderEvidence(builder, 'inhouse', 'experiments', false);
  assert.match(html, /<nav class="ptabs" role="tablist" aria-label="Detected platforms">/);
  assert.ok(html.includes('2 platforms found'));
  const tabs = [...html.matchAll(/<button class="ptab( on)?" role="tab" aria-selected="(true|false)" data-action="evidence" data-id="([^"]+)"/g)]
    .map((m) => [m[3], m[2]]);
  assert.deepEqual(tabs, [['launchdarkly', 'false'], ['inhouse', 'true']]);
  assert.ok(!html.includes('class="chip'));
});

test('renderEvidence: a single platform → no tab bar', () => {
  assert.ok(!renderEvidence(ebay, 'inhouse', 'experiments', false).includes('class="ptabs"'));
});

test('renderEvidence: Experiments and Feature flags tabs are disjoint', () => {
  const html = renderEvidence(builder, 'launchdarkly', 'flags', true);
  assert.ok(html.includes('Experiments 8') && html.includes('Feature flags 407'));
  assert.ok(!html.includes('All flags'));
  const keys = (h) => [...h.matchAll(/<div class="id mono">([^<·]+)/g)].map((m) => m[1].trim());
  const flagKeys = keys(html);
  const expKeys = keys(renderEvidence(builder, 'launchdarkly', 'experiments', true));
  assert.equal(flagKeys.length, 407);
  assert.equal(expKeys.length, 8);
  assert.ok(!expKeys.some((k) => flagKeys.includes(k)));
});

test('renderEvidence: only experiments → no tab switch, list shown under a plain count', () => {
  const exps = [1, 2, 3].map((n) => ({ key: `exp_${n}`, name: `Exp ${n}`, type: 'experiment', variant: '' }));
  const r = { ...ebay, platforms: [{ ...ebay.platforms[0], items: exps }] };
  const html = renderEvidence(r, 'inhouse', 'flags', false);
  assert.ok(!html.includes('class="seg"'));
  assert.ok(html.includes('Experiments 3'));
  assert.equal((html.match(/class="it"/g) || []).length, 3);
  assert.ok(!html.includes('No flags exposed'));
});

test('unassigned experiments show "Not assigned", never "Assigned"', () => {
  const r = { ...builder, platforms: [{ ...builder.platforms[1], items: [{ key: 'x_test', name: 'X test', type: 'experiment', variant: '' }] }] };
  const html = renderEvidence(r, 'inhouse', 'experiments', false);
  assert.ok(html.includes('>Not assigned<'));
  assert.ok(!html.includes('>Assigned<'));
});

test('renderEvidence lists assigned experiments before unassigned ones', () => {
  const items = [
    { key: 'a_test', name: 'A test', type: 'experiment', variant: '' },
    { key: 'b_test', name: 'B test', type: 'experiment', variant: 'treatment' },
    { key: 'c_test', name: 'C test', type: 'experiment', variant: '' },
    { key: 'd_test', name: 'D test', type: 'experiment', variant: 'control' },
  ];
  const r = { ...ebay, platforms: [{ ...ebay.platforms[0], items }] };
  const order = [...renderEvidence(r, 'inhouse', 'experiments', true).matchAll(/<div class="id mono">([^<·]+)/g)].map((m) => m[1].trim());
  assert.deepEqual(order, ['b_test', 'd_test', 'a_test', 'c_test']);
});

test('in-house evidence carries the server-side SDK caveat', () => {
  assert.ok(renderEvidence(ebay, 'inhouse', 'experiments', false).includes('server-side SDK'));
  assert.ok(!renderEvidence(builder, 'launchdarkly', 'experiments', false).includes('server-side SDK'));
});
