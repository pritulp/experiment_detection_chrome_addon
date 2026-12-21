import test from 'node:test';
import assert from 'node:assert/strict';
import { VENDORS, STACK, buildCollectorConfig } from '../src/registry.js';

const REQUIRED_VENDORS = ['optimizely', 'vwo', 'abtasty', 'kameleoon', 'convert', 'adobe_target', 'dynamic_yield',
  'monetate', 'sitespect', 'ablyft', 'webtrends_optimize', 'mutiny', 'intellimize', 'unbounce', 'omniconvert',
  'maxymiser', 'evolv', 'conductrics', 'varify', 'google_optimize', 'launchdarkly', 'split', 'flagsmith', 'unleash',
  'configcat', 'devcycle', 'flipt', 'cloudbees', 'firebase_remote_config', 'aws_appconfig', 'vercel_flags',
  'hypertune', 'statsig', 'eppo', 'growthbook', 'posthog', 'amplitude_experiment', 'absmartly'];
const TIER1 = ['statsig', 'kameleoon', 'abtasty', 'vwo', 'optimizely', 'launchdarkly', 'posthog', 'growthbook',
  'eppo', 'split', 'adobe_target', 'dynamic_yield', 'amplitude_experiment'];
const REQUIRED_STACK = ['ga', 'adobe_analytics', 'amplitude', 'mixpanel', 'heap', 'posthog', 'pendo', 'snowplow',
  'matomo', 'segment', 'mparticle', 'rudderstack', 'tealium_audiencestream', 'gtm', 'adobe_launch', 'tealium_iq',
  'ensighten', 'hotjar', 'fullstory', 'contentsquare', 'clarity', 'quantum_metric', 'logrocket', 'glassbox',
  'hubspot', 'marketo', 'pardot', 'meta_pixel', 'linkedin_insight', 'google_ads', 'tiktok_pixel', 'bing_uet',
  'onetrust', 'cookiebot', 'trustarc', 'didomi', 'usercentrics'];
const CATS = ['flags', 'web_ab', 'product_exp'];
const STACK_CATS = ['Analytics', 'CDP', 'Tag manager', 'Session replay', 'Marketing', 'Consent'];

test('every vendor is well-formed with unique ids', () => {
  const ids = new Set();
  for (const v of VENDORS) {
    for (const f of ['id', 'name', 'mono', 'color']) assert.ok(v[f], `${v.id} missing ${f}`);
    assert.ok(v.categories.length > 0, v.id);
    for (const c of v.categories) assert.ok(CATS.includes(c), `${v.id} bad category ${c}`);
    assert.ok(!ids.has(v.id), `duplicate ${v.id}`);
    ids.add(v.id);
    for (const k of ['globals', 'scripts', 'endpoints', 'storage', 'cookies', 'dom']) assert.ok(Array.isArray(v[k]), `${v.id}.${k}`);
  }
});

test('every supported vendor is present', () => {
  const ids = new Set(VENDORS.map((v) => v.id));
  for (const id of REQUIRED_VENDORS) assert.ok(ids.has(id), id);
});

test('sister products live under their company', () => {
  const by = Object.fromEntries(VENDORS.map((v) => [v.id, v]));
  assert.ok(by.optimizely.products.some((p) => /feature experimentation/i.test(p.name)));
  assert.ok(by.abtasty.products.some((p) => /flagship|feature/i.test(p.name)));
  assert.ok(by.kameleoon.products.some((p) => /full stack/i.test(p.name)));
  assert.ok(by.vwo.products.some((p) => /feature/i.test(p.name)));
});

test('tier-1 set is exact', () => {
  assert.deepEqual(VENDORS.filter((v) => v.tier === 1).map((v) => v.id).sort(), [...TIER1].sort());
});

test('Statsig spans flags and product experimentation; PostHog is vendor and stack', () => {
  const statsig = VENDORS.find((v) => v.id === 'statsig');
  assert.ok(statsig.categories.includes('flags') && statsig.categories.includes('product_exp'));
  assert.ok(VENDORS.some((v) => v.id === 'posthog'));
  assert.equal(STACK.find((s) => s.id === 'posthog').category, 'Analytics');
});

test('every stack tool is present and categorized', () => {
  const ids = new Set(STACK.map((s) => s.id));
  for (const id of REQUIRED_STACK) assert.ok(ids.has(id), id);
  for (const s of STACK) assert.ok(STACK_CATS.includes(s.category), `${s.id} ${s.category}`);
});

test('LaunchDarkly evalx GET endpoint matches builder.io URL', () => {
  const ld = VENDORS.find((v) => v.id === 'launchdarkly');
  const ep = ld.endpoints.find((e) => e.method === 'GET');
  assert.ok(ep.match.test('https://app.launchdarkly.com/sdk/evalx/615353df27e723246ce15b07/contexts/eyJ'));
});

test('buildCollectorConfig is JSON-safe', () => {
  const cfg = buildCollectorConfig();
  assert.deepEqual(JSON.parse(JSON.stringify(cfg)), cfg);
  assert.ok(cfg.globals.includes('optimizely'));
  assert.ok(cfg.getEndpoints.length > 0);
});
