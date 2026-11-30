'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { computeTarget, targetFromConfig, effectiveQuorum } = require('../lib/fusion');

test('OR: home if any source is home', () => {
  assert.equal(computeTarget('or', 2, ['away', 'home']), true);
  assert.equal(computeTarget('or', 2, ['away', 'away']), false);
  assert.equal(computeTarget('or', 2, ['unknown', 'away']), false);
});

test('AND: unknown counts as not home', () => {
  assert.equal(computeTarget('and', 2, ['home', 'home']), true);
  assert.equal(computeTarget('and', 2, ['home', 'away']), false);
  assert.equal(computeTarget('and', 2, ['home', 'unknown']), false);
});

test('QUORUM: N home sources required', () => {
  assert.equal(computeTarget('quorum', 2, ['home', 'home', 'away']), true);
  assert.equal(computeTarget('quorum', 2, ['home', 'away', 'away']), false);
});

test('no known state → null (keep native)', () => {
  assert.equal(computeTarget('or', 2, []), null);
  assert.equal(computeTarget('and', 2, ['unknown', 'unknown']), null);
  assert.equal(computeTarget('quorum', 2, ['unknown']), null);
});

test('quorum is capped to the number of sources', () => {
  assert.equal(effectiveQuorum(3, 1), 1);
  assert.equal(effectiveQuorum(2, 5), 2);
  // quorum 2 with a single source left must still allow home
  assert.equal(computeTarget('quorum', 2, ['home']), true);
});

test('unavailable sources are neutral', () => {
  // AND: an offline device doesn't force away
  assert.equal(computeTarget('and', 2, ['home', 'unavailable']), true);
  // OR: a stale offline device doesn't hold home
  assert.equal(computeTarget('or', 2, ['away', 'unavailable']), false);
  // QUORUM: cap follows reachable sources
  assert.equal(computeTarget('quorum', 2, ['home', 'unavailable']), true);
  // all offline → no data
  assert.equal(computeTarget('or', 2, ['unavailable', 'unavailable']), null);
});

test('targetFromConfig maps linked devices to runtime sources', () => {
  const cfg = {
    fusionMode: 'and',
    quorumN: 2,
    linkedDevices: {
      a: { id: 'a', deviceId: 'd1' },
      b: { id: 'b', deviceId: 'd2' },
    },
  };
  assert.equal(targetFromConfig(cfg, { a: { state: 'home' }, b: { state: 'home' } }), true);
  // missing runtime state = unknown → AND not home
  assert.equal(targetFromConfig(cfg, { a: { state: 'home' } }), false);
  assert.equal(targetFromConfig(cfg, { a: { state: 'home' }, b: { state: 'unavailable' } }), true);
  // runtime entries of unlinked sources are ignored
  assert.equal(targetFromConfig(cfg, { a: { state: 'away' }, b: { state: 'away' }, z: { state: 'home' } }), false);
});
