'use strict';

const { DEFAULTS } = require('./fusion');

const CONFIG_KEY = 'fusionConfig';
const RUNTIME_KEY = 'fusionRuntime';
const OWNER_API_KEY = 'ownerApiKey';

/**
 * @returns {object}
 */
function emptyConfig() {
  return { users: {} };
}

/**
 * Homey Pro API key used to write native presence (apps lack homey.presence write scope).
 * @param {import('homey').Homey} homey
 * @returns {string|null}
 */
function getOwnerApiKey(homey) {
  const raw = homey.settings.get(OWNER_API_KEY);
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

/**
 * @param {import('homey').Homey} homey
 * @param {string|null} token
 */
async function setOwnerApiKey(homey, token) {
  if (token == null || String(token).trim() === '') {
    if (typeof homey.settings.unset === 'function') {
      homey.settings.unset(OWNER_API_KEY);
    } else {
      await homey.settings.set(OWNER_API_KEY, '');
    }
    return null;
  }
  const trimmed = String(token).trim();
  await homey.settings.set(OWNER_API_KEY, trimmed);
  return trimmed;
}

/**
 * @param {string} userId
 * @param {string} [name]
 */
function defaultUserConfig(userId, name = '') {
  return {
    userId,
    name,
    enabled: true,
    fusionMode: DEFAULTS.fusionMode,
    quorumN: DEFAULTS.quorumN,
    delayHomeSec: DEFAULTS.delayHomeSec,
    delayAwaySec: DEFAULTS.delayAwaySec,
    linkedDevices: {},
    // null = auto (fusion). true/false = forced native present (until manual clear).
    forcedPresent: null,
  };
}

/**
 * Active force override.
 * @param {object|null} cfg
 * @returns {boolean}
 */
function isForced(cfg) {
  if (!cfg) return false;
  return cfg.forcedPresent === true || cfg.forcedPresent === false;
}

/**
 * @param {import('homey').Homey} homey
 */
function getConfig(homey) {
  const raw = homey.settings.get(CONFIG_KEY);
  if (!raw || typeof raw !== 'object') return emptyConfig();
  if (!raw.users || typeof raw.users !== 'object') return { ...raw, users: {} };
  return raw;
}

/**
 * @param {import('homey').Homey} homey
 * @param {object} config
 */
async function setConfig(homey, config) {
  await homey.settings.set(CONFIG_KEY, config);
}

/**
 * Runtime (per-source states, pending confirmation, last transition) lives in memory
 * and is persisted with a short debounce:
 * - every mutation is synchronous on one object → no lost updates between concurrent events;
 * - bursts of capability events cost one settings write instead of one each.
 * Losing the last few seconds on a crash is harmless: sources are re-read on boot.
 */
const RUNTIME_PERSIST_DELAY_MS = 5000;
const runtimeCache = new WeakMap(); // homey → { data, timer }

function runtimeEntry(homey) {
  let entry = runtimeCache.get(homey);
  if (!entry) {
    const raw = homey.settings.get(RUNTIME_KEY);
    const data = raw && typeof raw === 'object' && raw.users && typeof raw.users === 'object'
      ? raw
      : { users: {} };
    entry = { data, timer: null };
    runtimeCache.set(homey, entry);
  }
  return entry;
}

/**
 * @param {import('homey').Homey} homey
 */
function getRuntime(homey) {
  return runtimeEntry(homey).data;
}

/**
 * Write the in-memory runtime to settings now (boot / uninit).
 * @param {import('homey').Homey} homey
 */
async function flushRuntime(homey) {
  const entry = runtimeEntry(homey);
  if (entry.timer) {
    homey.clearTimeout(entry.timer);
    entry.timer = null;
  }
  await homey.settings.set(RUNTIME_KEY, entry.data);
}

function schedulePersist(homey) {
  const entry = runtimeEntry(homey);
  if (entry.timer) return;
  entry.timer = homey.setTimeout(() => {
    entry.timer = null;
    Promise.resolve(homey.settings.set(RUNTIME_KEY, entry.data)).catch(() => {});
  }, RUNTIME_PERSIST_DELAY_MS);
}

/**
 * @param {import('homey').Homey} homey
 * @param {object} runtime
 */
async function setRuntime(homey, runtime) {
  runtimeEntry(homey).data = runtime;
  schedulePersist(homey);
}

/**
 * @param {import('homey').Homey} homey
 * @param {string} userId
 */
function getUserConfig(homey, userId) {
  const config = getConfig(homey);
  return config.users[userId] || null;
}

/**
 * @param {import('homey').Homey} homey
 * @param {string} userId
 * @param {object} patch
 */
async function updateUserConfig(homey, userId, patch) {
  const config = getConfig(homey);
  const current = config.users[userId] || defaultUserConfig(userId);
  config.users[userId] = { ...current, ...patch, userId };
  await setConfig(homey, config);
  return config.users[userId];
}

/**
 * @param {import('homey').Homey} homey
 * @param {string} userId
 */
function getUserRuntime(homey, userId) {
  const runtime = getRuntime(homey);
  return runtime.users[userId] || {
    presenceSources: {},
    pendingHome: null,
    lastHome: null,
    lastTransitionAt: null,
    lastNativeWriteAt: null,
    lastWriteError: null,
  };
}

/**
 * @param {import('homey').Homey} homey
 * @param {string} userId
 * @param {object} patch
 */
async function updateUserRuntime(homey, userId, patch) {
  const runtime = getRuntime(homey);
  const current = getUserRuntime(homey, userId);
  runtime.users[userId] = { ...current, ...patch };
  schedulePersist(homey);
  return runtime.users[userId];
}

module.exports = {
  CONFIG_KEY,
  RUNTIME_KEY,
  OWNER_API_KEY,
  DEFAULTS,
  emptyConfig,
  defaultUserConfig,
  isForced,
  getConfig,
  setConfig,
  getRuntime,
  setRuntime,
  flushRuntime,
  getUserConfig,
  updateUserConfig,
  getUserRuntime,
  updateUserRuntime,
  getOwnerApiKey,
  setOwnerApiKey,
};
