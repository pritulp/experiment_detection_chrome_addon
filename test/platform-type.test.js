import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyze } from '../src/engine.js';
import { renderSummary } from '../src/ui/summary.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const pill = (html) => (html.match(/<span class="ptype (\w+)">([^<]*)<\/span>/) || []).slice(1);

test('summary labels the platform type neutrally', () => {
  assert.deepEqual(pill(renderSummary(analyze(load('ebay-raw.json')), {})), ['inhouse', 'Built in-house']);
  assert.deepEqual(pill(renderSummary(analyze(load('builder-raw.json')), {})), ['vendor', 'Third-party']);
  const mixed = { ...analyze(load('builder-raw.json')), verdict: 'mixed' };
  assert.deepEqual(pill(renderSummary(mixed, {})), ['mixed', 'In-house + third-party']);
  const none = { ...analyze(load('builder-raw.json')), verdict: 'none', headline: [] };
  assert.deepEqual(pill(renderSummary(none, {})), []);
});

test('no sales or vendor-affiliated wording anywhere in the summary', () => {
  for (const name of ['ebay-raw.json', 'builder-raw.json']) {
    const html = renderSummary(analyze(load(name)), {});
    assert.ok(html.includes('EXPERIMENTATION ON THIS SITE'));
    assert.doesNotMatch(html, /compet|opportunit|displace|in use/i);
  }
  assert.equal('opportunity' in analyze(load('ebay-raw.json')), false);
});

const CAVEAT = "Could also be a vendor's server-side SDK, which isn't visible from the browser.";
test('in-house verdicts carry the server-side SDK caveat; vendor-only ones do not', () => {
  const ebay = analyze(load('ebay-raw.json'));
  const builder = analyze(load('builder-raw.json'));
  assert.ok(renderSummary(ebay, {}).includes(CAVEAT.replaceAll("'", '&#39;')));
  assert.ok(!renderSummary(builder, {}).includes('server-side SDK'));
  const mixed = { ...builder, verdict: 'mixed', headline: [builder.headline[0], ebay.headline[0]] };
  assert.ok(renderSummary(mixed, {}).includes('server-side SDK'));
  assert.doesNotMatch(ebay.headline[0].how, /no third-party SDK/);
  assert.equal(ebay.headline[0].how, 'Experiments are assigned by their own servers, with no third-party script on the page.');
});
