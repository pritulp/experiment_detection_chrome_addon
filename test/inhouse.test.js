import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { detectInhouse } from '../src/inhouse.js';
import { matchVendors, claimedKeys } from '../src/parsers.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const ebay = load('ebay-raw.json');
const builder = load('builder-raw.json');
const claimed = (raw) => claimedKeys(matchVendors(raw));
function raw(over = {}) {
  return { url: 'https://shop.example.com/', host: 'shop.example.com', ts: 0, globals: {}, globalKeys: [], vendorApi: {},
    resources: [], scripts: [], cookies: {}, local: {}, session: {}, dataLayer: [], inline: [], dom: [], refetched: [],
    net: null, errors: [], ...over };
}
const sig = (r, kind) => r.signals.find((s) => s.kind === kind);

test('ebay → strong in-house with experiment 348238', () => {
  const r = detectInhouse(ebay, claimed(ebay));
  assert.ok(r);
  assert.equal(sig(r, 'inline').strength, 'strong');
  assert.equal(sig(r, 'global').strength, 'medium');
  const exp = r.items.find((i) => i.experimentId === '348238');
  assert.ok(exp, 'experiment 348238 found');
  assert.equal(exp.type, 'experiment');
  assert.equal(exp.variant, '0');
  assert.equal(exp.name, 'Live tile redesign seller and channel');
  assert.equal(r.items.find((i) => i.key === 'EP_ELEVATED_TRAITS').type, 'flag');
});

test('builder.io → weak only (b_visitor), LaunchDarkly keys not used', () => {
  const r = detectInhouse(builder, claimed(builder));
  assert.deepEqual(r.signals.map((s) => [s.kind, s.strength]), [['storage', 'weak']]);
  assert.match(r.signals[0].detail, /b_visitor/);
  assert.deepEqual(r.items, []);
});

test('false positives do not trigger', () => {
  const r = raw({
    cookies: { utag_main_ses_id: '1797825371177%3Bexp-session', _uetvid: 'x' },
    local: { _uetvid_exp: 'Sat, 15 Jan 2028 03:40:08 GMT' },
    resources: [
      'https://www.facebook.com/tr/?id=1&ev=PageView&expv2[0]=pl1&expv2[1]=el3',
      'https://googleads.g.doubleclick.net/pagead/viewthroughconversion/1/?tag_exp=115616985~115938465',
      'https://ad.doubleclick.net/activity;src=1;tag_exp=1~2;_dc_test=1',
    ],
    inline: [{ source: 'inline-script', container: 'document', data: { ctx: "getContext('experimental-webgl')" } }],
  });
  assert.equal(detectInhouse(r, claimed(r)), null);
});

test('single cookie named test never yields more than weak', () => {
  const r = detectInhouse(raw({ cookies: { test: '1' } }), claimed(raw()));
  assert.ok(r === null || r.signals.every((s) => s.strength === 'weak'));
});

test('first-party JSON response with experiment/variant pairs is strong; third-party is ignored', () => {
  const body = { assignments: [{ experiment: 'checkout_v3', variant: 'treatment_b' }, { experiment: 'pdp_sticky_atc', variant: 'control' }] };
  const r = detectInhouse(raw({ net: [{ url: 'https://shop.example.com/api/exp/assign', method: 'GET', body }] }), claimed(raw()));
  assert.equal(sig(r, 'network').strength, 'strong');
  assert.deepEqual(r.items.map((i) => [i.key, i.variant]), [['checkout_v3', 'treatment_b'], ['pdp_sticky_atc', 'control']]);
  const third = detectInhouse(raw({ net: [{ url: 'https://api.thirdparty.io/assign', method: 'GET', body }] }), claimed(raw()));
  assert.equal(third, null);
});

test('experiment-named global with structured data is strong', () => {
  const r = detectInhouse(raw({ globalKeys: ['__EXPERIMENTS__'], globals: { __EXPERIMENTS__: { search_rank_test: 'B', new_nav_exp: 'control' } } }), claimed(raw()));
  assert.equal(sig(r, 'global').strength, 'strong');
  assert.equal(r.items.length, 2);
});

test('dataLayer exposure events are medium evidence', () => {
  const r = detectInhouse(raw({ dataLayer: [{ event: 'experiment_viewed', experiment_id: 'hp_hero', variant_id: 'B' }] }), claimed(raw()));
  assert.equal(sig(r, 'exposure').strength, 'medium');
  assert.deepEqual(r.items.map((i) => [i.key, i.variant]), [['hp_hero', 'B']]);
});

test('vendor SDK exposures in dataLayer are not in-house evidence (GrowthBook site case)', () => {
  const dl = [{ event: 'experiment_viewed', experiment_id: 'www-ax5-bandit', variation_id: 1 }];
  const r0 = raw({ globals: { dataLayer: dl }, dataLayer: dl });
  const claimedItems = { storage: new Set(), globals: new Set(), urls: new Set(), items: new Set(['www-ax5-bandit']) };
  assert.equal(detectInhouse(r0, claimedItems), null);
});

test('dataLayer global itself never counts as "experiment data in a page variable"', () => {
  const dl = [{ event: 'experiment_viewed', experiment_id: 'hp_hero', variant_id: 'B' }, { event: 'experiment_viewed', experiment_id: 'hp_nav', variant_id: 'A' }];
  const r = detectInhouse(raw({ globals: { dataLayer: dl }, dataLayer: dl }), claimed(raw()));
  assert.ok(!r.signals.some((s) => s.kind === 'global'));
  assert.equal(r.signals.find((s) => s.kind === 'exposure').strength, 'medium');
});

test('bundler chunk maps with "experiments" in file paths are not treatment names (posthog.com case)', () => {
  const g = { ___chunkMapping: { 'component---src-pages-experiments-index-tsx': ['/component---src-pages-experiments-index-tsx-3f2a.js'] } };
  assert.equal(detectInhouse(raw({ globals: g }), claimed(raw())), null);
});

test('experiment keys already explained by a vendor never count as in-house, wherever they appear', () => {
  const g = { _gsap: { cache: [{ experiment: 'www-ax5-bandit', variant: 2 }, { experiment: 'cta-blog-test', variant: 0 }] } };
  const c = { storage: new Set(), globals: new Set(), urls: new Set(), items: new Set(['www-ax5-bandit', 'cta-blog-test']) };
  assert.equal(detectInhouse(raw({ globals: g }), c), null);
});

test('experiment list with no variant for this visitor (Next.js data) → "Not assigned", medium, not strong', () => {
  const experiments = ['booking-2021-12-22-mweb_remove_cta', 'acq-2026-01-21-sticky_searchbar', 'booking-2026-05-18-two_hour_minimums']
    .map((k) => ({ experiment_key: k, variation_key: null }));
  const r = detectInhouse(raw({ inline: [{ source: '__NEXT_DATA__', container: 'document', data: { props: { pageProps: { jotai: { experiments } } } } }] }), claimed(raw()));
  assert.equal(r.items.length, 3);
  assert.ok(r.items.every((i) => i.type === 'experiment' && i.variant === ''));
  const s = sig(r, 'inline');
  assert.equal(s.strength, 'medium');
  assert.equal(s.text, 'Experiment names listed in the page, none assigned to this visitor');
});

test('experiment list where variants are assigned stays strong', () => {
  const experiments = [{ experiment_key: 'a_test', variation_key: 'treatment' }, { experiment_key: 'b_test', variation_key: null }];
  const r = detectInhouse(raw({ inline: [{ source: '__NEXT_DATA__', container: 'document', data: { experiments } }] }), claimed(raw()));
  assert.equal(sig(r, 'inline').strength, 'strong');
  assert.equal(sig(r, 'inline').text, 'Experiment assignments embedded in the page');
});
