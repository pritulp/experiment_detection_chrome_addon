// Records chrome.* calls made by src/deepscan.js.
export function fakeChrome({ grant = true, hasPermission = false, stored = {}, registered = [] } = {}) {
  const calls = [];
  const state = { stored: { ...stored }, registered: [...registered], hasPermission };
  const chrome = {
    calls, state,
    permissions: {
      request: async (p) => { calls.push(['permissions.request', p]); if (grant) state.hasPermission = true; return grant; },
      remove: async (p) => { calls.push(['permissions.remove', p]); state.hasPermission = false; return true; },
      contains: async (p) => { calls.push(['permissions.contains', p]); return state.hasPermission; },
    },
    scripting: {
      registerContentScripts: async (s) => { calls.push(['register', s]); state.registered.push(...s.map((x) => x.id)); },
      unregisterContentScripts: async (f) => { calls.push(['unregister', f]); state.registered = state.registered.filter((id) => !f.ids.includes(id)); },
      getRegisteredContentScripts: async (f) => state.registered.filter((id) => !f || !f.ids || f.ids.includes(id)).map((id) => ({ id })),
    },
    storage: { local: {
      get: async (k) => ({ [k]: state.stored[k] }),
      set: async (o) => { calls.push(['storage.set', o]); Object.assign(state.stored, o); },
    } },
  };
  return chrome;
}
