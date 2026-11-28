// Section "Combining sources" plus the per-document store of page-level policy.
import { tighten, defaultPolicyValue } from './attributes.js';
import { POLICY_ATTRIBUTES } from './util.js';

/**
 * @typedef {Object} PagePolicy
 * @property {boolean} hasHeader  response had a WAM-Policy field
 * @property {Object} defaults    page default for each policy attribute
 * @property {string[]} blockSelectors
 * @property {{label:string, rules:Object}[]} categoryRules
 * @property {{trigger:string, requires:string}[]} dependencies
 * @property {boolean} unusable   some named policy file is unusable
 * @property {boolean} reportOnly
 * @property {string[]} reportTo
 */

export function defaultPagePolicy() {
  return combineSources([], { hasHeader: false });
}

/**
 * Combine the sources of page-level policy.
 * Defaults: tighten every given value; absent => all / auto / none.
 * Constraints: all of them apply. Report-only: on only if every source (and at least one) turns it on. report-to: all.
 * An unusable policy file contributes nothing except the unusable flag.
 *
 * @param {import('./header.js').PolicySource[]} sources
 * @param {{hasHeader?: boolean}} [opts]
 * @returns {PagePolicy}
 */
export function combineSources(sources, opts = {}) {
  const defaults = {};
  for (const attr of POLICY_ATTRIBUTES) {
    let value = null;
    for (const s of sources) {
      if (s.usable === false) continue;
      if (!(attr in s.defaults)) continue;
      value = value === null ? s.defaults[attr] : tighten(attr, value, s.defaults[attr]);
    }
    defaults[attr] = value === null ? defaultPolicyValue(attr) : value;
  }
  const policy = {
    hasHeader: opts.hasHeader ?? sources.some((s) => s.kind === 'header'),
    defaults,
    blockSelectors: [],
    categoryRules: [],
    dependencies: [],
    unusable: false,
    reportOnly: false,
    reportTo: [],
  };
  for (const s of sources) {
    if (s.usable === false) { policy.unusable = true; continue; }
    policy.blockSelectors.push(...s.constraints.blockSelectors);
    policy.categoryRules.push(...s.constraints.categoryRules);
    policy.dependencies.push(...s.constraints.dependencies);
    policy.reportTo.push(...s.reportTo);
  }
  // On only if there is at least one source and every source turns it on (an unusable file does not).
  policy.reportOnly = sources.length > 0 && sources.every((s) => s.usable !== false && s.reportOnly);
  return policy;
}

const store = new WeakMap();

/** Attach page-level policy to a Document (the "node document" of its nodes). */
export function setPagePolicy(document, policy) { store.set(document, policy); return policy; }

export function getPagePolicy(document) {
  if (!document) return defaultPagePolicy();
  let p = store.get(document);
  if (!p) { p = defaultPagePolicy(); store.set(document, p); }
  return p;
}
