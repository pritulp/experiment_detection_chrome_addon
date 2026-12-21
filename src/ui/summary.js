// Main screen: what experimentation the site runs.

import { esc, bars, tile, plural, INHOUSE_CAVEAT } from './dom.js';

const CHECK_ROWS = [
  ['flags', 'Feature flags / gating'],
  ['web_ab', 'Web A/B testing'],
  ['product_exp', 'Product experimentation'],
  ['inhouse', 'In-house tooling'],
];

const PLATFORM_TYPE = { vendor: 'Third-party', inhouse: 'Built in-house', mixed: 'In-house + third-party' };

function timeAgo(ts) {
  const s = Math.max(0, Math.round((Date.now() - (ts || Date.now())) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)}m ago`;
}

function hero(report, state) {
  const [a, b] = report.headline;
  let body;
  if (!a) {
    body = `<div class="big"><span>No experimentation detected</span></div>
      <p class="hero-how">We didn't find an experimentation or feature-flag tool on this page.</p>`;
  } else {
    const second = b ? `<span class="plus">+ ${esc(b.kind === 'inhouse' ? 'an in-house platform' : b.name)}</span>` : '';
    const n = a.signals.length;
    body = `<div class="big">${tile(a, 'lg')}<span>${esc(a.name)}</span>${second}</div>
      <p class="hero-how">${esc(a.how)}</p>
      ${report.headline.some((x) => x.kind === 'inhouse') ? `<p class="caveat">${esc(INHOUSE_CAVEAT)}</p>` : ''}
      <div class="confidence">${bars(a.bars, 'lg')}<div><b>${esc(a.label)}</b><small>${plural(n, 'independent signal', 'independent signals')} ${n === 1 ? 'found' : 'agree'}</small></div></div>`;
  }
  const hint = report.deepScanHint && !state.deepScan ? '<p class="hint">Deep scan would catch more here.</p>' : '';
  const type = PLATFORM_TYPE[report.verdict];
  const pill = type ? `<span class="ptype ${esc(report.verdict)}">${type}</span>` : '';
  return `<section class="hero hero-${esc(report.verdict)}"><div class="hero-top"><div class="eyebrow">EXPERIMENTATION ON THIS SITE</div>${pill}</div>${body}${hint}</section>`;
}

function checkValue(key, row) {
  if (row.status === 'none') return '<span class="val none">None seen</span>';
  if (key === 'inhouse') {
    const c = row.platforms[0];
    return row.status === 'found'
      ? `<span class="val found">${bars(c.bars, 'sm')}Strong signals</span>`
      : `<span class="val weak">${bars(c.bars, 'sm', 'weak')}Weak signals</span>`;
  }
  const tone = row.status === 'found' ? 'ok' : 'weak';
  return `<span class="val ${row.status}">${row.platforms.map((c) =>
    `<span class="who">${bars(c.bars, 'sm', tone)}${tile(c, 'xs')}${esc(c.product || c.name)}</span>`).join('')}</span>`;
}

function evidenceTarget(report) {
  return report.headline[0] || report.platforms[0] || null;
}

export function renderSummary(report, state = {}) {
  const target = evidenceTarget(report);
  const evidence = target
    ? `<button class="evidence-link" data-action="evidence" data-id="${esc(target.id)}">
        <span>${plural(report.counts.experiments, 'experiment', 'experiments')}, ${plural(report.counts.flags, 'flag', 'flags')}</span>
        <b>See evidence ›</b></button>`
    : '';
  const banner = state.needsReload
    ? '<div class="banner"><span>Reload this page to deep-scan it</span><button data-action="reload">Reload</button></div>'
    : '';
  const stats = `<div class="stats">${report.stats.map((s) => `<div class="stat"><b>${Number(s.n) || 0}</b><span>${esc(s.label)}</span></div>`).join('')}</div>`;
  const checks = `<div class="card checks">${CHECK_ROWS.map(([key, label]) =>
    `<div class="row"><span class="label">${label}</span>${checkValue(key, report.checks[key])}</div>`).join('')}</div>`;
  const stack = `<div class="card stack">${report.stack.map((c) => `<div class="cat-row"><div class="cat">${esc(c.category)}</div><div class="tools">${
    c.tools.length ? c.tools.map((t) => `<span class="tool">${tile(t, 'xs')}${esc(t.name)}</span>`).join('') : '<span class="none">None seen</span>'
  }</div></div>`).join('')}</div>`;

  return `
    <header class="top"><b class="host">${esc(report.host)}</b><span class="brand">Experiment Detector</span></header>
    ${banner}
    ${hero(report, state)}
    ${stats}
    <h4 class="section-h">Experimentation check</h4>
    ${checks}
    ${evidence}
    <h4 class="section-h">Marketing &amp; analytics stack <span>${report.stackCount} found</span></h4>
    ${stack}
    <footer class="foot">
      <div class="foot-row">
        <span>Scanned ${timeAgo(state.scannedAt)}</span>
        <button class="link" data-action="rescan">↻ Rescan</button>
      </div>
      <label class="toggle"><input type="checkbox" data-action="deepscan"${state.deepScan ? ' checked' : ''}>
        <span class="switch"></span><span><b>Deep scan</b> catches more on sites that hide their tools</span></label>
      <div class="credit">by <a href="https://www.linkedin.com/in/pritul-patel" target="_blank" rel="noopener">Pritul Patel</a></div>
    </footer>`;
}
