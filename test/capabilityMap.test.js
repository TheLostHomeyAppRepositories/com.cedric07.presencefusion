'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mapCapabilityValue, resolveCapability } = require('../lib/capabilityMap');

test('mapCapabilityValue: booleans, numbers, strings', () => {
  assert.equal(mapCapabilityValue('presence', true), 'home');
  assert.equal(mapCapabilityValue('presence', false), 'away');
  assert.equal(mapCapabilityValue('presence', 1), 'home');
  assert.equal(mapCapabilityValue('presence', 0), 'away');
  assert.equal(mapCapabilityValue('presence', 'Present'), 'home');
  assert.equal(mapCapabilityValue('presence', 'away'), 'away');
  assert.equal(mapCapabilityValue('presence', 'maybe'), null);
  assert.equal(mapCapabilityValue('presence', null), null);
});

test('mapCapabilityValue: invert', () => {
  assert.equal(mapCapabilityValue('presence', true, true), 'away');
  assert.equal(mapCapabilityValue('presence', 'off', true), 'home');
});

test('resolveCapability: prefers presence capabilities, never battery', () => {
  assert.equal(
    resolveCapability({ capabilities: ['alarm_battery', 'onoff', 'alarm_presence'] }, 'presence', 'auto'),
    'alarm_presence',
  );
  assert.equal(
    resolveCapability({ capabilities: ['alarm_battery', 'measure_battery', 'alarm_tamper'] }, 'presence', 'auto'),
    'alarm_tamper',
  );
  assert.equal(resolveCapability({ capabilities: ['onoff'] }, 'presence', 'onoff'), 'onoff');
});
