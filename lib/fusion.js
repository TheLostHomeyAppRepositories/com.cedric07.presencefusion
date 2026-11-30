'use strict';

const DEFAULTS = {
  fusionMode: 'or',
  quorumN: 2,
  delayHomeSec: 5,
  delayAwaySec: 60,
};

/**
 * Quorum actually applied: never more than the number of linked sources,
 * so unlinking a source can't make "home" unreachable.
 * @param {number} quorumN
 * @param {number} sourceCount
 * @returns {number}
 */
function effectiveQuorum(quorumN, sourceCount) {
  const n = Math.max(1, Math.floor(Number(quorumN)) || DEFAULTS.quorumN);
  if (sourceCount > 0) return Math.min(n, sourceCount);
  return n;
}

/**
 * Fuse per-source states into a home/away target.
 * - OR: home if any source is home.
 * - AND: home only if every source is home (unknown counts as not home).
 * - QUORUM: home if at least N sources are home (N capped to source count).
 * Unavailable sources (device offline / deleted) are neutral: left out entirely.
 * Returns null when no source has a known state (keep native as is).
 *
 * @param {'or'|'and'|'quorum'} mode
 * @param {number} quorumN
 * @param {Array<'home'|'away'|'unknown'|'unavailable'>} states one entry per source
 * @returns {boolean|null} true=home, false=away, null=no data
 */
function computeTarget(mode, quorumN, states) {
  const list = (Array.isArray(states) ? states : []).filter((s) => s !== 'unavailable');
  const known = list.filter((s) => s === 'home' || s === 'away');
  if (!known.length) return null;

  const homeCount = list.filter((s) => s === 'home').length;

  if (mode === 'and') {
    return homeCount === list.length;
  }
  if (mode === 'quorum') {
    return homeCount >= effectiveQuorum(quorumN, list.length);
  }
  return homeCount > 0;
}

/**
 * Fusion target for a user config + runtime sources.
 * Linked devices define the source list; missing runtime state = unknown.
 * @param {object} cfg user config
 * @param {Record<string, object>} sources runtime presenceSources
 * @returns {boolean|null}
 */
function targetFromConfig(cfg, sources) {
  const src = sources || {};
  const links = Object.values((cfg && cfg.linkedDevices) || {});
  const mode = (cfg && cfg.fusionMode) || DEFAULTS.fusionMode;
  const quorumN = (cfg && cfg.quorumN) || DEFAULTS.quorumN;

  const states = links.length
    ? links.map((link) => {
      const key = link && (link.id || link.deviceId);
      const st = key && src[key] ? src[key].state : null;
      return st === 'home' || st === 'away' || st === 'unavailable' ? st : 'unknown';
    })
    : Object.values(src)
      .map((s) => s && s.state)
      .filter((s) => s === 'home' || s === 'away');

  return computeTarget(mode, quorumN, states);
}

module.exports = {
  DEFAULTS,
  effectiveQuorum,
  computeTarget,
  targetFromConfig,
};
