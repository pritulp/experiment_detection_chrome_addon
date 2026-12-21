#!/usr/bin/env node
// Dev-only live check (not packaged). Drives a headless Chrome on a throwaway profile via the
// DevTools protocol and runs the extension's real pipeline on each site:
//   collect(cfg) in the page's main world  →  analyze(raw) in Node.
// Pass 2 pre-installs src/hook.js at document start, i.e. what Deep scan does.
//
// Usage: node scripts/live-check.mjs https://www.builder.io https://www.ebay.com ...
//        CHROME=/path/to/chrome node scripts/live-check.mjs <urls>

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collect } from '../src/collector.js';
import { buildCollectorConfig } from '../src/registry.js';
import { analyze } from '../src/engine.js';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const SETTLE_MS = Number(process.env.SETTLE_MS || 5000);
const urls = process.argv.slice(2);
if (!urls.length) { console.error('usage: node scripts/live-check.mjs <url> [...]'); process.exit(1); }

const hookSource = fs.readFileSync(new URL('../src/hook.js', import.meta.url), 'utf8');
const collectExpr = `(${collect.toString()})(${JSON.stringify(buildCollectorConfig())})`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'expdet-live-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1366,900',
], { stdio: 'ignore' });

async function cdpVersion() {
  for (let i = 0; i < 50; i++) {
    try { return await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(200); }
  }
  throw new Error('Chrome did not start');
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else listeners.forEach((l) => l(msg));
  };
  const ready = new Promise((r) => { ws.onopen = r; });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const msgId = ++id;
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params, sessionId }));
  });
  return { ready, send, on: (fn) => listeners.push(fn), close: () => ws.close() };
}

async function scan(cdp, url, deep) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => cdp.send(m, p, sessionId);
  await s('Page.enable');
  await s('Runtime.enable');
  if (deep) await s('Page.addScriptToEvaluateOnNewDocument', { source: hookSource });
  await s('Page.navigate', { url });
  await sleep(SETTLE_MS);
  const res = await s('Runtime.evaluate', { expression: collectExpr, awaitPromise: true, returnByValue: true, timeout: 15000 });
  await cdp.send('Target.closeTarget', { targetId });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
  return res.result.value;
}

function summarize(url, report, raw, deep) {
  const h = report.headline.map((c) => `${c.name}${c.product ? ` (${c.product})` : ''} ${c.bars}/5`).join(' + ') || '—';
  const weak = report.platforms.filter((c) => !report.headline.includes(c)).map((c) => `${c.name} ${c.bars}/5`).join(', ');
  const rows = Object.entries(report.checks).map(([k, r]) => `${k}:${r.status}`).join(' ');
  return {
    url, pass: deep ? 'deep' : 'click', verdict: report.verdict, headline: h, weak: weak || '',
    experiments: report.counts.experiments, flags: report.counts.flags, rows,
    stack: report.stack.flatMap((c) => c.tools.map((t) => t.name)).join(', '),
    net: raw.net ? raw.net.length : null, title: raw.url,
  };
}

const out = [];
try {
  const { webSocketDebuggerUrl } = await cdpVersion();
  const cdp = connect(webSocketDebuggerUrl);
  await cdp.ready;
  for (const url of urls) {
    // Warm-up visit: some sites serve a bot check to a brand-new profile on the first request.
    try { await scan(cdp, url, false); } catch { /* ignore */ }
    for (const deep of [false, true]) {
      try {
        const raw = await scan(cdp, url, deep);
        const report = analyze(raw, { deepScan: deep });
        const row = summarize(url, report, raw, deep);
        if (process.env.DETAIL) {
          row.detail = report.platforms.map((c) => ({ id: c.id, bars: c.bars,
            signals: c.signals.map((x) => `${x.kind}/${x.strength}: ${x.text} [${x.detail}]`),
            sample: c.items.slice(0, 4).map((i) => `${i.type}:${i.key}=${i.variant}`) }));
          if (process.env.DUMP) fs.writeFileSync(path.join(process.env.DUMP, `${new URL(url).hostname}-${deep ? 'deep' : 'click'}.json`), JSON.stringify(raw));
        }
        out.push(row);
        console.log(JSON.stringify(row));
      } catch (e) {
        const row = { url, pass: deep ? 'deep' : 'click', error: String(e.message || e) };
        out.push(row);
        console.log(JSON.stringify(row));
      }
    }
  }
  cdp.close();
} finally {
  chrome.kill();
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true });
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
