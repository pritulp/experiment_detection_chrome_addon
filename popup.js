// Popup controller: scan the active tab → analyze → render summary / evidence.

import { collect } from './src/collector.js';
import { buildCollectorConfig } from './src/registry.js';
import { analyze } from './src/engine.js';
import { renderSummary } from './src/ui/summary.js';
import { renderEvidence } from './src/ui/evidence.js';
import { enableDeepScan, disableDeepScan, syncDeepScan, needsReload } from './src/deepscan.js';

const BLOCKED_HOSTS = /^(chromewebstore\.google\.com|chrome\.google\.com|microsoftedge\.microsoft\.com)$/i;

/** Pages Chrome won't let an extension script, or that make no sense to scan. */
export function isScannable(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  if (BLOCKED_HOSTS.test(u.hostname) && (u.hostname !== 'chrome.google.com' || u.pathname.startsWith('/webstore'))) return false;
  if (/\.pdf$/i.test(u.pathname)) return false;
  return true;
}

/** Reject if the promise has not settled within ms. */
export function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    Promise.resolve(promise).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

const SCAN_TIMEOUT_MS = 6000;

const state = {
  tabId: null, raw: null, report: null, deepScan: false, needsReload: false, scannedAt: 0,
  screen: 'main', evidenceId: null, view: 'experiments', showAll: false, query: '',
};

const app = () => document.getElementById('app');

function message(title, body, retry) {
  app().innerHTML = `<div class="message"><b>${title}</b><p>${body}</p>${retry ? '<button class="primary" data-action="rescan">↻ Try again</button>' : ''}</div>`;
}

function skeleton() {
  app().innerHTML = `<div class="skeleton" aria-busy="true" aria-label="Scanning">
    <div class="sk sk-line short"></div><div class="sk sk-hero"></div>
    <div class="sk-row"><div class="sk sk-cell"></div><div class="sk sk-cell"></div><div class="sk sk-cell"></div></div>
    <div class="sk sk-card"></div><div class="sk sk-card tall"></div></div>`;
}

function render() {
  if (!state.report) return;
  app().innerHTML = state.screen === 'evidence'
    ? renderEvidence(state.report, state.evidenceId, state.view, state.showAll, state.query)
    : renderSummary(state.report, state);
}

async function scan() {
  skeleton();
  try {
    const [res] = await withTimeout(chrome.scripting.executeScript({
      target: { tabId: state.tabId }, world: 'MAIN', func: collect, args: [buildCollectorConfig()],
    }), SCAN_TIMEOUT_MS, 'scan timed out');
    state.raw = res && res.result;
    if (!state.raw) throw new Error('no result');
    state.report = analyze(state.raw, { deepScan: state.deepScan });
    state.needsReload = needsReload(state.raw, state.deepScan);
    state.scannedAt = Date.now();
    state.screen = 'main';
    render();
  } catch (e) {
    console.error('Experiment Detector scan failed', e);
    message('Something went wrong scanning this page.', 'The page may still be loading, or it blocked the scan.', true);
  }
}

async function onAction(el) {
  const action = el.dataset.action;
  if (action === 'rescan') return scan();
  if (action === 'evidence') {
    Object.assign(state, { screen: 'evidence', evidenceId: el.dataset.id, view: 'experiments', showAll: false, query: '' });
    return render();
  }
  if (action === 'back') { state.screen = 'main'; return render(); }
  if (action === 'view') { Object.assign(state, { view: el.dataset.view, showAll: false, query: '' }); return render(); }
  if (action === 'more') { state.showAll = true; return render(); }
  if (action === 'reload') { await chrome.tabs.reload(state.tabId); window.close(); }
  return undefined;
}

async function onDeepScanToggle(input) {
  if (input.checked) {
    const on = await enableDeepScan(); // inside the user gesture, so Chrome can prompt
    state.deepScan = on;
    state.needsReload = on;
    if (!on) input.checked = false;
  } else {
    await disableDeepScan();
    state.deepScan = false;
    state.needsReload = false;
  }
  if (state.report) state.report = analyze(state.raw, { deepScan: state.deepScan });
  render();
}

async function init() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el || el.dataset.action === 'deepscan' || el.dataset.action === 'search') return;
    onAction(el);
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches('input[data-action="deepscan"]')) onDeepScanToggle(e.target);
  });
  document.addEventListener('input', (e) => {
    if (!e.target.matches('input[data-action="search"]')) return;
    state.query = e.target.value;
    state.showAll = true;
    const pos = e.target.selectionStart;
    render();
    const box = document.querySelector('input[data-action="search"]');
    if (box) { box.focus(); box.setSelectionRange(pos, pos); }
  });

  try { state.deepScan = await syncDeepScan(); } catch { state.deepScan = false; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !isScannable(tab.url || '')) {
    message("Can't scan this page.", 'Open a regular website and try again.', false);
    return;
  }
  state.tabId = tab.id;
  scan();
}

if (typeof document !== 'undefined' && typeof chrome !== 'undefined' && chrome.scripting) {
  document.addEventListener('DOMContentLoaded', init);
}
