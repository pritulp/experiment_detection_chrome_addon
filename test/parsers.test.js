import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { matchVendors, claimedKeys } from '../src/parsers.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const builder = load('builder-raw.json');
const ebay = load('ebay-raw.json');

/** Minimal RawSignals with overrides. */
function raw(over = {}) {
  return { url: 'https://shop.example.com/', host: 'shop.example.com', ts: 0, globals: {}, globalKeys: [], vendorApi: {},
    resources: [], scripts: [], cookies: {}, local: {}, session: {}, dataLayer: [], inline: [], dom: [], refetched: [],
    net: null, errors: [], ...over };
}
const only = (r) => {
  const m = matchVendors(r);
  assert.equal(m.length, 1, `expected one vendor, got ${m.map((x) => x.vendor.id)}`);
  return m[0];
};
const kinds = (m) => [...new Set(m.signals.map((s) => s.kind))].sort();

test('builder.io → LaunchDarkly with 3 signal kinds', () => {
  const m = only(builder);
  assert.equal(m.vendor.id, 'launchdarkly');
  assert.deepEqual(kinds(m), ['code', 'network', 'storage']);
  assert.ok(m.items.length > 400);
  assert.equal(m.items.filter((i) => i.type === 'experiment').length, 8);
  assert.equal(m.items.find((i) => i.key === 'experiments-projects-page-redesign').variant, 'Variation 1 · off');
  assert.equal(m.items.find((i) => i.key === 'signup-ip-blocklist').variant, 'Variation 3');
  const code = m.signals.find((s) => s.kind === 'code');
  assert.equal(code.text, 'SDK bundled into their own code');
  assert.equal(m.signals.find((s) => s.kind === 'network').strength, 'strong');
});

test('ebay → no vendors', () => {
  assert.deepEqual(matchVendors(ebay).map((m) => m.vendor.id), []);
});

test('Meta and Google URLs never match a vendor', () => {
  const r = raw({ resources: [
    'https://www.facebook.com/tr/?id=1&ev=PageView&expv2[0]=pl1&expv2[1]=el3',
    'https://googleads.g.doubleclick.net/pagead/viewthroughconversion/1/?tag_exp=115616985~115938465',
    'https://ad.doubleclick.net/activity;src=1;tag_exp=1~2;_dc_test=1',
  ] });
  assert.deepEqual(matchVendors(r), []);
});

test('claimedKeys lists what vendors explained', () => {
  const c = claimedKeys(matchVendors(builder));
  assert.ok(c.storage.has('ld:$anonUserId'));
  assert.ok([...c.urls].some((u) => u.includes('/sdk/evalx/')));
});

// ---------- tier-1 vendors ----------

test('statsig: storage cache + endpoint, experiment and gate items', () => {
  const init = {
    feature_gates: { g1: { name: 'new_checkout_gate', value: true, rule_id: 'r' } },
    dynamic_configs: { d1: { name: 'pricing_page_test', value: { cta: 'b' }, rule_id: 'r', group_name: 'Test B', is_experiment_active: true, is_user_in_experiment: true } },
  };
  const m = only(raw({
    resources: ['https://featuregates.org/v1/initialize'],
    local: { 'statsig.cached.evaluations.123': JSON.stringify({ source: 'Network', data: JSON.stringify(init) }) },
  }));
  assert.equal(m.vendor.id, 'statsig');
  const exp = m.items.find((i) => i.key === 'pricing_page_test');
  assert.equal(exp.type, 'experiment');
  assert.equal(exp.variant, 'Test B');
  assert.equal(m.items.find((i) => i.key === 'new_checkout_gate').variant, 'on');
});

test('optimizely web: api assignments, product Web', () => {
  const m = only(raw({
    globalKeys: ['optimizely'], globals: { optimizely: '[present]' },
    scripts: ['https://cdn.optimizely.com/js/123456.js'],
    vendorApi: { optimizely: { active: ['111'], variationMap: { 111: { id: '9', name: 'Variation #1' } },
      experiments: { 111: { name: 'PDP Hero Test', variations: { 9: 'Variation #1' } } } } },
  }));
  assert.equal(m.vendor.id, 'optimizely');
  assert.equal(m.product, 'Optimizely Web');
  assert.deepEqual(m.items.map((i) => [i.name, i.variant, i.type]), [['PDP Hero Test', 'Variation #1', 'experiment']]);
});

test('optimizely FX: datafile endpoint → product Feature Experimentation', () => {
  const m = only(raw({
    resources: ['https://cdn.optimizely.com/datafiles/AbC123.json'],
    refetched: [{ url: 'https://cdn.optimizely.com/datafiles/AbC123.json', body: { experiments: [{ id: '5', key: 'search_ranking_v2', variations: [{ id: '1', key: 'on' }] }], featureFlags: [{ key: 'new_nav' }] } }],
  }));
  assert.equal(m.product, 'Optimizely Feature Experimentation');
  assert.ok(m.items.some((i) => i.key === 'search_ranking_v2' && i.type === 'experiment'));
  assert.ok(m.items.some((i) => i.key === 'new_nav' && i.type === 'flag'));
});

test('vwo: api + combi cookie', () => {
  const m = only(raw({
    globalKeys: ['_vwo_code'], globals: { _vwo_code: '[present]' },
    scripts: ['https://dev.visualwebsiteoptimizer.com/j.php?a=1'],
    vendorApi: { vwo: { 12: { name: 'Homepage headline', combination_chosen: '2', comb_n: { 1: 'Control', 2: 'Variation-1' } } } },
    cookies: { _vis_opt_exp_12_combi: '2', _vwo_uuid_v2: 'x' },
  }));
  assert.equal(m.vendor.id, 'vwo');
  assert.deepEqual(m.items.map((i) => [i.name, i.variant]), [['Homepage headline', 'Variation-1']]);
});

test('kameleoon: active experiments via API', () => {
  const m = only(raw({
    globalKeys: ['Kameleoon'], globals: { Kameleoon: '[present]' }, cookies: { kameleoonVisitorCode: 'x' },
    vendorApi: { kameleoon: [{ id: 77, name: 'Cart upsell', variation: { id: 3, name: 'Upsell B' } }] },
  }));
  assert.equal(m.vendor.id, 'kameleoon');
  assert.deepEqual(m.items.map((i) => [i.name, i.variant, i.experimentId]), [['Cart upsell', 'Upsell B', '77']]);
});

test('abtasty: tests on page; flagship hint picks the product', () => {
  const m = only(raw({
    globalKeys: ['ABTasty'], scripts: ['https://try.abtasty.com/abc.js'],
    vendorApi: { abtasty: { 501: { name: 'Banner color', variationName: 'Orange', type: 'ab' } } },
  }));
  assert.equal(m.vendor.id, 'abtasty');
  assert.deepEqual(m.items.map((i) => [i.name, i.variant]), [['Banner color', 'Orange']]);
  const f = only(raw({ resources: ['https://decision.flagship.io/v2/env/campaigns'], local: { ABTastyFlagship: 'x' } }));
  assert.equal(f.product, 'AB Tasty Feature Experimentation (Flagship)');
});

test('launchdarkly: global client alone is enough to detect', () => {
  const m = only(raw({ globalKeys: ['LDClient'], globals: { LDClient: '[present]' } }));
  assert.equal(m.vendor.id, 'launchdarkly');
  assert.equal(m.signals[0].kind, 'global');
});

test('posthog: flag variants via API and decide endpoint', () => {
  const m = only(raw({
    globalKeys: ['posthog'], resources: ['https://us.i.posthog.com/decide/?v=3'],
    vendorApi: { posthog: { 'onboarding-experiment': 'test', 'dark-mode': true } },
  }));
  assert.equal(m.vendor.id, 'posthog');
  assert.equal(m.items.find((i) => i.key === 'onboarding-experiment').type, 'experiment');
  assert.equal(m.items.find((i) => i.key === 'onboarding-experiment').variant, 'test');
  assert.equal(m.items.find((i) => i.key === 'dark-mode').type, 'flag');
});

test('growthbook: results in experiments, features as flags', () => {
  const m = only(raw({
    globalKeys: ['growthbook'], cookies: { gbuuid: 'x' },
    vendorApi: { growthbook: { results: { 'checkout-cta': { variationId: 1, value: 'green', inExperiment: true } }, features: ['new-search'] } },
  }));
  assert.equal(m.vendor.id, 'growthbook');
  const e = m.items.find((i) => i.key === 'checkout-cta');
  assert.equal(e.type, 'experiment');
  assert.equal(e.variant, 'Variation 1 · green');
  assert.equal(m.items.find((i) => i.key === 'new-search').type, 'flag');
});

test('eppo: flag config endpoint', () => {
  const m = only(raw({
    resources: ['https://fscdn.eppo.cloud/api/flag-config/v1/config'],
    refetched: [{ url: 'https://fscdn.eppo.cloud/api/flag-config/v1/config', body: { flags: { 'recs-algo-test': { enabled: true }, 'banner': { enabled: false } } } }],
  }));
  assert.equal(m.vendor.id, 'eppo');
  assert.equal(m.items.length, 2);
  assert.equal(m.items.find((i) => i.key === 'recs-algo-test').type, 'experiment');
});

test('split: splitChanges endpoint and SPLITIO storage', () => {
  const m = only(raw({
    resources: ['https://sdk.split.io/api/splitChanges?since=-1'], local: { 'SPLITIO.split.new_header': '{}' },
    refetched: [{ url: 'https://sdk.split.io/api/splitChanges?since=-1', body: { ff: { d: [{ name: 'new_header', treatments: ['on', 'off'] }] } } }],
  }));
  assert.equal(m.vendor.id, 'split');
  assert.deepEqual(m.items.map((i) => i.key), ['new_header']);
});

test('adobe target: ttMETA campaigns', () => {
  const m = only(raw({
    scripts: ['https://assets.example-cdn.com/at.js'], cookies: { mbox: 'x' },
    vendorApi: { adobe_target: { version: '2.11', meta: [{ CampaignName: 'Hero AB', CampaignId: '42', RecipeName: 'Experience B', MboxName: 'target-global-mbox' }] } },
  }));
  assert.equal(m.vendor.id, 'adobe_target');
  assert.deepEqual(m.items.map((i) => [i.name, i.variant]), [['Hero AB', 'Experience B']]);
});

test('dynamic yield: campaigns from DYO', () => {
  const m = only(raw({
    globalKeys: ['DY', 'DYO'], scripts: ['https://cdn.dynamicyield.com/api/123/api_dynamic.js'], cookies: { _dyid: 'x' },
    vendorApi: { dynamic_yield: { 900: { name: 'Homepage banner test', variations: [{ id: 1, name: 'Var A' }] } } },
  }));
  assert.equal(m.vendor.id, 'dynamic_yield');
  assert.deepEqual(m.items.map((i) => [i.name, i.variant]), [['Homepage banner test', 'Var A']]);
});

test('amplitude experiment: vardata endpoint', () => {
  const m = only(raw({
    resources: ['https://api.lab.amplitude.com/v1/vardata?user_id=x'],
    refetched: [{ url: 'https://api.lab.amplitude.com/v1/vardata?user_id=x', body: { 'pricing-exp': { key: 'treatment', value: 'treatment' } } }],
  }));
  assert.equal(m.vendor.id, 'amplitude_experiment');
  assert.deepEqual(m.items.map((i) => [i.key, i.variant, i.type]), [['pricing-exp', 'treatment', 'experiment']]);
});

test('tier-2 generic global alone is only weak evidence', () => {
  const m = only(raw({ globalKeys: ['mutiny'] }));
  assert.equal(m.vendor.id, 'mutiny');
  assert.equal(m.signals[0].strength, 'weak');
});

test('vwo: new Wingify loader (edge.wingify.net tag + _wingify_code) is detected', () => {
  const m = only(raw({ host: 'wingify.com', scripts: ['https://edge.wingify.net/tag/1271785.js'], globalKeys: ['_wingify_code'] }));
  assert.equal(m.vendor.id, 'vwo');
  assert.ok(m.signals.some((s) => s.kind === 'global' && s.strength === 'strong'));
  assert.ok(m.signals.some((s) => s.kind === 'code'));
});

test('claimedKeys includes the keys of vendor items', () => {
  const c = claimedKeys(matchVendors(builder));
  assert.ok(c.items.has('experiments-start-trial-step'));
});

// ---------- gaps found in vendor docs (2026-12-20) ----------

test('statsig: alternate API hosts from Statsig CSP docs are recognised', () => {
  for (const host of ['featureassets.org', 'api.statsigcdn.com', 'assetsconfigcdn.org', 'beyondwickedmapping.org']) {
    const m = only(raw({ resources: [`https://${host}/v1/initialize`] }));
    assert.equal(m.vendor.id, 'statsig', host);
  }
});

test('optimizely: Performance Edge global → Web; SDK v6 global → Feature Experimentation', () => {
  assert.equal(only(raw({ globalKeys: ['optimizelyEdge'] })).product, 'Optimizely Web');
  assert.equal(only(raw({ globalKeys: ['optimizelySdk'] })).product, 'Optimizely Feature Experimentation');
});

test('abtasty: getCampaignHistory fallback gives campaign → variation ids', () => {
  const m = only(raw({ globalKeys: ['ABTasty'], vendorApi: { abtasty: { __history: { 246802: 346802 } } } }));
  assert.deepEqual(m.items.map((i) => [i.experimentId, i.variant]), [['246802', 'Variation 346802']]);
});

test('growthbook: script-tag globals are recognised', () => {
  assert.equal(only(raw({ globalKeys: ['growthbook_queue'] })).vendor.id, 'growthbook');
});

test('amplitude: Web Experimentation tag is the web A/B product', () => {
  const m = only(raw({ scripts: ['https://cdn.amplitude.com/script/abc.experiment.js'], resources: ['https://unpkg.com/@amplitude/experiment-tag@1/dist/experiment-tag.min.js'] }));
  assert.equal(m.vendor.id, 'amplitude_experiment');
  assert.equal(m.product, 'Amplitude Web Experimentation');
  assert.deepEqual(m.productCategories, ['web_ab']);
});

test('posthog: flags from the ph_*_posthog persistence blob', () => {
  const blob = JSON.stringify({ $enabled_feature_flags: { 'pricing-test': 'variant-b', 'new-nav': true } });
  const m = only(raw({ local: { 'ph_phc_abc_posthog': blob } }));
  assert.equal(m.vendor.id, 'posthog');
  assert.deepEqual(m.items.map((i) => [i.key, i.variant]), [['pricing-test', 'variant-b'], ['new-nav', 'on']]);
});

test('posthog: $flag_call_reported keys + getFeatureFlag values from the API', () => {
  const blob = JSON.stringify({ $flag_call_reported: { 'pricing-currency': ['undefined'], 'homepage-hero-test': ['control'] } });
  const m = only(raw({ local: { ph_tok_posthog: blob }, vendorApi: { posthog: { 'homepage-hero-test': 'test' } } }));
  assert.deepEqual(m.items.map((i) => [i.key, i.variant]), [['pricing-currency', ''], ['homepage-hero-test', 'test']]);
});

test('statsig: hashed (numeric) names are labelled, raw hash kept as key', () => {
  const init = { dynamic_configs: { 53069540: { name: '53069540', group_name: 'Test', is_experiment_active: true } } };
  const m = only(raw({ vendorApi: { statsig: init }, globalKeys: ['__STATSIG__'] }));
  assert.equal(m.items[0].name, 'Name hidden (hashed by Statsig)');
  assert.equal(m.items[0].key, '53069540');
});
