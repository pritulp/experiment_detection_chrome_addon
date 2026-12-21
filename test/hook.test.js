import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/hook.js', import.meta.url), 'utf8');
const tick = () => new Promise((r) => setImmediate(r));

function page(fetchImpl) {
  const ctx = { location: { href: 'https://shop.example.com/', hostname: 'shop.example.com' }, URL, JSON, Promise, setTimeout, fetch: fetchImpl };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  return ctx;
}
const response = (body, type = 'application/json') => ({
  headers: { get: () => type },
  text: async () => body,
  clone() { return response(body, type); },
});

test('hook buffers matching JSON responses and leaves the page response untouched', async () => {
  const ld = '{"flag-a":{"value":true,"variation":0}}';
  const w = page(async (url) => response(url.includes('launchdarkly') ? ld : 'console.log(1)', url.endsWith('.js') ? 'text/javascript' : 'application/json'));
  const res = await w.fetch('https://app.launchdarkly.com/sdk/evalx/x');
  assert.equal(await res.text(), ld);
  await w.fetch('https://cdn.example.com/a.js');
  await tick(); await tick();
  assert.equal(w.__EXPDET_NET__.length, 1);
  assert.equal(w.__EXPDET_NET__[0].url, 'https://app.launchdarkly.com/sdk/evalx/x');
  assert.equal(w.__EXPDET_NET__[0].body['flag-a'].variation, 0);
});

test('hook captures first-party experiment-ish paths but not third-party ones', async () => {
  const w = page(async () => response('{"assignments":[{"experiment":"a","variant":"b"}]}'));
  await w.fetch('/api/exp/assign');
  await w.fetch('https://other.com/api/exp/assign');
  await tick(); await tick();
  assert.deepEqual([...w.__EXPDET_NET__].map((r) => String(r.url)), ['https://shop.example.com/api/exp/assign']);
});

test('a failing page fetch still rejects with the original error', async () => {
  const w = page(async () => { throw new Error('net down'); });
  await assert.rejects(w.fetch('https://app.launchdarkly.com/sdk/evalx/x'), /net down/);
});

test('buffer is capped at 50 entries', async () => {
  const w = page(async () => response('{"a":1}'));
  for (let i = 0; i < 60; i++) await w.fetch(`https://app.launchdarkly.com/sdk/evalx/${i}`);
  await tick(); await tick();
  assert.equal(w.__EXPDET_NET__.length, 50);
});

test('hook keeps one entry per URL (latest wins), so rescans never fill the buffer', async () => {
  let n = 0;
  const w = page(async () => response(`{"n":${++n}}`));
  for (let i = 0; i < 5; i++) await w.fetch('https://app.launchdarkly.com/sdk/evalx/same');
  await tick(); await tick();
  assert.equal(w.__EXPDET_NET__.length, 1);
  assert.equal(w.__EXPDET_NET__[0].body.n, 5);
});

test('hook understands URL objects passed to fetch', async () => {
  const w = page(async () => response('{"a":1}'));
  await w.fetch(new URL('https://app.launchdarkly.com/sdk/evalx/u'));
  await tick(); await tick();
  assert.equal(w.__EXPDET_NET__.length, 1);
});
