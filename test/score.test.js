import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreSignals, barsFor, labelFor, passesGate } from '../src/score.js';

const S = (kind, strength) => ({ kind, strength, text: '', detail: '' });

test('builder.io LaunchDarkly = 8.5 → 5 bars', () => {
  const s = scoreSignals([S('network', 'strong'), S('storage', 'strong'), S('code', 'medium')], true);
  assert.equal(s, 8.5);
  assert.equal(barsFor(s), 5);
  assert.equal(labelFor(5), 'Strong evidence');
});

test('eBay in-house = 5.5 → 4 bars', () => {
  assert.equal(barsFor(scoreSignals([S('inline', 'strong'), S('global', 'medium')], true)), 4);
  assert.equal(labelFor(4), 'Strong evidence');
});

test('builder.io weak in-house = 1 bar, fails gate', () => {
  const sig = [S('storage', 'weak')];
  const b = barsFor(scoreSignals(sig, false));
  assert.equal(b, 1);
  assert.equal(labelFor(1), 'Weak signal');
  assert.equal(passesGate({ kind: 'inhouse', bars: b, signals: sig }), false);
});

test('same kind counted once at strongest', () => {
  assert.equal(scoreSignals([S('network', 'weak'), S('network', 'strong')], false), 3);
});

test('in-house with 2 bars but no strong signal fails gate', () => {
  const sig = [S('exposure', 'medium'), S('storage', 'medium')];
  assert.equal(passesGate({ kind: 'inhouse', bars: barsFor(scoreSignals(sig, false)), signals: sig }), false);
  assert.equal(passesGate({ kind: 'vendor', bars: 2, signals: sig }), true);
});

test('labels and zero', () => {
  assert.equal(barsFor(0), 0);
  assert.equal(labelFor(0), '');
  assert.equal(labelFor(3), 'Good evidence');
  assert.equal(labelFor(2), 'Some evidence');
});
