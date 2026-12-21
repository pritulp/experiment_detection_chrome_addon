import test from 'node:test';
import assert from 'node:assert/strict';
import { HOOK_ID, enableDeepScan, disableDeepScan, syncDeepScan, needsReload } from '../src/deepscan.js';
import { fakeChrome } from './helpers/fake-chrome.js';

const withChrome = async (c, fn) => { globalThis.chrome = c; try { return await fn(); } finally { delete globalThis.chrome; } };

test('enableDeepScan registers hook only after permission granted', async () => {
  const c = fakeChrome({ grant: true });
  assert.equal(await withChrome(c, enableDeepScan), true);
  const names = c.calls.map((x) => x[0]);
  assert.ok(names.indexOf('permissions.request') < names.indexOf('register'));
  const reg = c.calls.find((x) => x[0] === 'register')[1][0];
  assert.deepEqual(reg, { id: HOOK_ID, js: ['src/hook.js'], world: 'MAIN', runAt: 'document_start', matches: ['<all_urls>'], allFrames: false, persistAcrossSessions: true });
  assert.equal(c.state.stored.deepScan, true);
});

test('enableDeepScan returns false and registers nothing when denied', async () => {
  const c = fakeChrome({ grant: false });
  assert.equal(await withChrome(c, enableDeepScan), false);
  assert.ok(!c.calls.some((x) => x[0] === 'register'));
  assert.notEqual(c.state.stored.deepScan, true);
});

test('disableDeepScan unregisters, drops permission, stores false', async () => {
  const c = fakeChrome({ hasPermission: true, stored: { deepScan: true }, registered: [HOOK_ID] });
  await withChrome(c, disableDeepScan);
  assert.deepEqual(c.state.registered, []);
  assert.equal(c.state.hasPermission, false);
  assert.equal(c.state.stored.deepScan, false);
});

test('syncDeepScan unregisters when permission is gone', async () => {
  const c = fakeChrome({ hasPermission: false, stored: { deepScan: true }, registered: [HOOK_ID] });
  assert.equal(await withChrome(c, syncDeepScan), false);
  assert.deepEqual(c.state.registered, []);
  assert.equal(c.state.stored.deepScan, false);
});

test('syncDeepScan keeps it on (and registered) when permission is present', async () => {
  const c = fakeChrome({ hasPermission: true, stored: { deepScan: true }, registered: [] });
  assert.equal(await withChrome(c, syncDeepScan), true);
  assert.deepEqual(c.state.registered, [HOOK_ID]);
});

test('needsReload true when deep scan on and no buffer', () => {
  assert.equal(needsReload({ net: null }, true), true);
  assert.equal(needsReload({ net: [] }, true), false);
  assert.equal(needsReload({ net: null }, false), false);
});
