// Deep scan: optional <all_urls> permission + a document-start MAIN-world hook (src/hook.js)
// that records experiment/flag network responses so collect() can read them later.

export const HOOK_ID = 'expdet-hook';
const ORIGINS = { origins: ['<all_urls>'] };
const SCRIPT = {
  id: HOOK_ID, js: ['src/hook.js'], world: 'MAIN', runAt: 'document_start',
  matches: ['<all_urls>'], allFrames: false, persistAcrossSessions: true,
};

const api = () => globalThis.chrome;

async function isRegistered() {
  const list = await api().scripting.getRegisteredContentScripts({ ids: [HOOK_ID] });
  return list.length > 0;
}

async function ensureRegistered() {
  if (!(await isRegistered())) await api().scripting.registerContentScripts([SCRIPT]);
}

async function unregister() {
  try { await api().scripting.unregisterContentScripts({ ids: [HOOK_ID] }); } catch { /* not registered */ }
}

/** Must be called from a user gesture (click handler) so Chrome shows the permission prompt. */
export async function enableDeepScan() {
  const granted = await api().permissions.request(ORIGINS);
  if (!granted) return false;
  await ensureRegistered();
  await api().storage.local.set({ deepScan: true });
  return true;
}

export async function disableDeepScan() {
  await unregister();
  try { await api().permissions.remove(ORIGINS); } catch { /* already gone */ }
  await api().storage.local.set({ deepScan: false });
}

/** Reconcile stored state with reality (the user may remove the permission in chrome://extensions). */
export async function syncDeepScan() {
  const { deepScan } = await api().storage.local.get('deepScan');
  if (!deepScan) return false;
  const has = await api().permissions.contains(ORIGINS);
  if (!has) {
    await unregister();
    await api().storage.local.set({ deepScan: false });
    return false;
  }
  await ensureRegistered();
  return true;
}

/** Deep scan is on but this tab loaded before the hook existed. */
export function needsReload(raw, deepScanOn) {
  return !!deepScanOn && (!raw || raw.net === null || raw.net === undefined);
}
