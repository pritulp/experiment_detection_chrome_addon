// Evidence drill-down: how we know, and what they're running.

import { esc, bars, tile, plural, INHOUSE_CAVEAT } from './dom.js';

const PAGE = 5;
const SEARCH_THRESHOLD = 20;
const ICONS = { network: '⇄', storage: '▤', global: '◈', code: '{ }', inline: '⟨⟩', exposure: '↗', dom: '◧' };
const STRENGTH = { strong: 'Strong', medium: 'Medium', weak: 'Weak' };
const CATEGORY = { flags: 'Feature flags', web_ab: 'Web A/B testing', product_exp: 'Product experimentation' };

function variantClass(v) {
  if (!v) return 'none';
  if (/control|· off$|^off$/i.test(v)) return 'ctl';
  if (/· on$|^on$/i.test(v)) return 'b';
  return 'a';
}

export function renderEvidence(report, platformId, view = 'experiments', showAll = false, query = '') {
  const c = report.platforms.find((x) => x.id === platformId) || report.platforms[0];
  if (!c) return '<header class="ev-head"><button class="link" data-action="back">‹ Back</button><b>Evidence</b></header><p class="empty">Nothing to show.</p>';

  const all = report.platforms;
  const tabs = all.length > 1
    ? `<nav class="ptabs" role="tablist" aria-label="Detected platforms">
        <div class="ptabs-h">${all.length} platforms found <span>· tap to switch</span></div>
        <div class="ptabs-row">${all.map((x) => {
          const on = x.id === c.id;
          return `<button class="ptab${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-action="evidence" data-id="${esc(x.id)}">${tile(x, 'md')}<span class="ptab-t"><b>${esc(x.kind === 'inhouse' ? 'In-house' : x.name)}</b>${bars(x.bars, 'sm', x.bars >= 2 ? 'ok' : 'weak')}</span></button>`;
        }).join('')}</div></nav>`
    : '';
  const category = c.kind === 'inhouse' ? 'Built in-house' : (c.categories.map((k) => CATEGORY[k]).filter(Boolean).join(', ') || 'Vendor');

  const signals = c.signals.map((s) => `<div class="sig"><span class="ic">${ICONS[s.kind] || '•'}</span>
      <div><div class="w">${esc(s.text)}</div><div class="d mono">${esc(s.detail)}</div></div>
      <span class="str ${esc(s.strength)}">${STRENGTH[s.strength] || ''}</span></div>`).join('');

  const experiments = c.items.filter((i) => i.type === 'experiment');
  const flags = c.items.filter((i) => i.type !== 'experiment');
  const both = experiments.length > 0 && flags.length > 0;
  const showFlags = flags.length > 0 && (view === 'flags' || !experiments.length);
  // Assigned items first (stable), so what this visitor actually got is on top.
  let list = (showFlags ? flags : experiments).map((i, n) => [i, n])
    .sort((a, b) => (!a[0].variant - !b[0].variant) || a[1] - b[1]).map(([i]) => i);
  const searchable = list.length > SEARCH_THRESHOLD;
  const q = String(query || '').toLowerCase();
  if (q) list = list.filter((i) => i.key.toLowerCase().includes(q) || i.name.toLowerCase().includes(q));
  const shown = showAll ? list : list.slice(0, PAGE);
  const rows = shown.map((i) => `<div class="it"><div class="it-main"><div class="nm">${esc(i.name)}</div>
      <div class="id mono">${esc(i.key)}${i.experimentId ? ` · #${esc(i.experimentId)}` : ''}</div></div>
      <span class="var ${variantClass(i.variant)}">${esc(i.variant || 'Not assigned')}</span></div>`).join('');
  const more = list.length > shown.length ? `<button class="more" data-action="more">Show ${list.length - shown.length} more</button>` : '';
  const empty = shown.length ? '' : `<div class="empty">${q ? 'No matches.' : `No ${showFlags ? 'flags' : 'experiments'} exposed to this browser.`}</div>`;

  return `
    <header class="ev-head"><button class="link" data-action="back">‹ Back</button><b>Evidence</b><span class="host">${esc(report.host)}</span>${tabs}</header>
    <div class="who-row">${tile(c, 'lg')}<div class="who-text"><div class="n">${esc(c.name)}${c.product ? ` <span class="product">· ${esc(c.product)}</span>` : ''}</div>
      <div class="s">${esc(category)} · ${esc(c.label || 'No evidence')} · ${plural(c.signals.length, 'signal', 'signals')}</div></div>${bars(c.bars, 'sm', c.bars >= 2 ? 'ok' : 'weak')}</div>
    ${c.kind === 'inhouse' ? `<p class="ev-caveat">${esc(INHOUSE_CAVEAT)}</p>` : ''}
    <h4 class="section-h">How we know</h4>
    <div class="card how">${signals}</div>
    <h4 class="section-h">What they're running <span>this visitor's assignment</span></h4>
    ${both
    ? `<div class="seg" role="tablist"><button class="${showFlags ? '' : 'on'}" role="tab" aria-selected="${!showFlags}" data-action="view" data-view="experiments">Experiments ${experiments.length}</button>
      <button class="${showFlags ? 'on' : ''}" role="tab" aria-selected="${showFlags}" data-action="view" data-view="flags">Feature flags ${flags.length}</button></div>`
    : `<div class="seg-one">${showFlags ? `Feature flags ${flags.length}` : `Experiments ${experiments.length}`}</div>`}
    ${searchable ? `<input class="search" data-action="search" type="search" placeholder="Search ${list.length} items…" value="${esc(query)}">` : ''}
    <div class="card list">${rows}${empty}${more}</div>
    <p class="note">Long or sensitive values (lists, IPs, JSON) are hidden; we show on/off or short text. Variants are the ones served to <i>this</i> browser.</p>`;
}
