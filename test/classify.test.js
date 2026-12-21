import test from 'node:test';
import assert from 'node:assert/strict';
import { humanize, isExperiment, displayVariant, isSensitive } from '../src/classify.js';

test('humanize strips experiments- prefix and sentence-cases', () => {
  assert.equal(humanize('experiments-start-trial-step'), 'Start trial step');
  assert.equal(humanize('live.tileRedesignSellerAndChannel'), 'Live tile redesign seller and channel');
  assert.equal(humanize('EP_ELEVATED_TRAITS'), 'Ep elevated traits');
});

test('isExperiment rules', () => {
  assert.equal(isExperiment('experiments-start-trial-step', true), true);
  assert.equal(isExperiment('checkout_ab', 'b'), true);
  assert.equal(isExperiment('dark-mode', true), false);
  assert.equal(isExperiment('live.tileRedesignSellerAndChannel', { treatedExperiment: '348238' }), true);
  assert.equal(isExperiment('EP_ELEVATED_TRAITS', true, { container: 'experiments' }), false);
  assert.equal(isExperiment('homepage.EagerPagination', {}, { container: 'experiments' }), true);
  assert.equal(isExperiment('anything', 1, { vendorSaysExperiment: true }), true);
});

test('displayVariant hides long/sensitive values', () => {
  assert.equal(displayVariant(true, 0), 'Variation 0 · on');
  assert.equal(displayVariant(false, 1), 'Variation 1 · off');
  assert.equal(displayVariant('treatment_b'), 'treatment_b');
  assert.equal(displayVariant(['1.2.3.4'], 3), 'Variation 3');
  assert.equal(displayVariant('x'.repeat(41), 2), 'Variation 2');
  assert.equal(displayVariant('a', 0, 'Blue CTA'), 'Blue CTA');
});

test('isSensitive flags emails, IPs, URLs, tokens', () => {
  for (const v of ['a@b.co', '49.207.233.154', '2406:7400:63::1', 'https://x.y', 'sk_' + 'A9f'.repeat(9)]) {
    assert.equal(isSensitive(v), true, v);
  }
  assert.equal(isSensitive('control'), false);
});
