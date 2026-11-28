// Section "Attributes": value parsing for every attribute defined there.
import { splitAsciiWhitespace, asciiLower, trimAscii } from './util.js';

export const GRANTS = Object.freeze(['annotate', 'reorder', 'add', 'fill', 'replace']);
const OUTPUT_KEYWORDS = ['auto', 'exact', 'free'];
const MEMORY_ORDER = ['none', 'session', 'user'];

/** @typedef {{grants: Set<string>, replaceable: boolean}} OutputPolicy */

/**
 * wam-policy-input. Keywords match ASCII case-insensitively. Anything else,
 * including the empty string and values with surrounding whitespace, is `none`.
 * (No whitespace trimming: the attribute is a single keyword, not a list.)
 */
export function parseInput(value) {
  if (typeof value !== 'string') return 'none';
  const v = asciiLower(trimAscii(value));
  return v === 'all' ? 'all' : 'none';
}

/** wam-policy-memory. Anything not `none`/`session`/`user` is `none`. */
export function parseMemory(value) {
  if (typeof value !== 'string') return 'none';
  const v = asciiLower(trimAscii(value));
  return MEMORY_ORDER.includes(v) ? v : 'none';
}

/** The `exact` output policy: no grants, not replaceable in derived output. */
export function exactOutput() {
  return { grants: new Set(), replaceable: false };
}
export function autoOutput() {
  return { grants: new Set(), replaceable: true };
}

/**
 * wam-policy-output. Returns an output policy (page grants, derived-replaceable).
 * @returns {OutputPolicy}
 */
export function parseOutput(value, { pageDefault = false } = {}) {
  if (typeof value !== 'string') return exactOutput();
  // a token that appears more than once counts once
  const tokens = [...new Set(splitAsciiWhitespace(value).map(asciiLower))];
  if (tokens.length === 0) return exactOutput(); // empty (or whitespace-only) string
  const isKeyword = (t) => OUTPUT_KEYWORDS.includes(t);
  for (const t of tokens) {
    if (!isKeyword(t) && !GRANTS.includes(t)) return exactOutput(); // undefined token
  }
  if (tokens.some(isKeyword)) {
    // a keyword must stand alone
    if (tokens.length !== 1) return exactOutput();
    switch (tokens[0]) {
      case 'auto': return autoOutput();
      case 'exact': return exactOutput();
      default: return { grants: new Set(GRANTS), replaceable: true }; // free
    }
  }
  const grants = new Set(tokens);
  // As a page default a list of grants leaves derived-replaceable true ("Combining sources").
  return { grants, replaceable: pageDefault || grants.has('replace') };
}

const IMPORTANCE = ['critical', 'high', 'normal', 'low', 'background'];

/** wam-intent-importance. Absent => `normal` (caller handles absence); invalid => `critical`. */
export function parseImportance(value) {
  if (typeof value !== 'string') return 'normal';
  const v = asciiLower(trimAscii(value));
  return IMPORTANCE.includes(v) ? v : 'critical';
}
export { IMPORTANCE };

/** wam-policy-requires: list of IDs, compared exactly (case-sensitive). */
export function parseRequires(value) {
  if (typeof value !== 'string') return [];
  return [...new Set(splitAsciiWhitespace(value))];
}

/** wam-intent-category: list of labels, ASCII-lowercased (see README ambiguity). */
export function parseCategories(value) {
  if (typeof value !== 'string') return [];
  return [...new Set(splitAsciiWhitespace(value).map(asciiLower))];
}

export const OPERATION_NAMES = Object.freeze([
  'include', 'generate', 'annotate', 'reorder', 'add', 'fill', 'replace',
]);

/**
 * wam-provenance-operation: list of `name[:explanation]` entries. The spec does
 * not say what to do with a malformed entry, so every entry is returned with a
 * `valid` flag instead of being dropped.
 * @returns {{name: string, explanation: (string|null), valid: boolean, raw: string}[]}
 */
export function parseOperation(value) {
  if (typeof value !== 'string') return [];
  return splitAsciiWhitespace(value).map((raw) => {
    const i = raw.indexOf(':');
    const name = asciiLower(i < 0 ? raw : raw.slice(0, i));
    const explanation = i < 0 ? null : raw.slice(i + 1);
    let valid = OPERATION_NAMES.includes(name);
    if (explanation !== null && !/^[a-z0-9-]+$/.test(explanation)) valid = false;
    return { name, explanation, valid, raw };
  });
}

/**
 * wam-provenance-source: a URL, possibly empty. Presence of the attribute is
 * what matters for third-party content; the URL is resolved if it can be.
 * @returns {{empty: boolean, url: (string|null)}}
 */
export function parseSource(value, base) {
  if (typeof value !== 'string' || value === '') return { empty: true, url: null };
  try { return { empty: false, url: new URL(value, base).href }; } catch { return { empty: false, url: null }; }
}

/** wam-provenance-citation / wam-intent-description: opaque strings. */
export function parseText(value) {
  return typeof value === 'string' ? value : null;
}

// ---- tightening (section "Tightening") ----

export function tightenInput(a, b) { return a === 'none' || b === 'none' ? 'none' : 'all'; }
export function tightenMemory(a, b) {
  return MEMORY_ORDER[Math.min(MEMORY_ORDER.indexOf(a), MEMORY_ORDER.indexOf(b))];
}
export function tightenOutput(a, b) {
  const grants = new Set([...a.grants].filter((g) => b.grants.has(g)));
  return { grants, replaceable: a.replaceable && b.replaceable };
}
export function tighten(attr, a, b) {
  switch (attr) {
    case 'wam-policy-input': return tightenInput(a, b);
    case 'wam-policy-output': return tightenOutput(a, b);
    case 'wam-policy-memory': return tightenMemory(a, b);
    default: throw new TypeError(`not a policy attribute: ${attr}`);
  }
}
/** Page-default form of a wam-policy-output value (see parseOutput). */
export function parsePageDefaultOutput(value) { return parseOutput(value, { pageDefault: true }); }
export function parsePolicyValue(attr, value) {
  switch (attr) {
    case 'wam-policy-input': return parseInput(value);
    case 'wam-policy-output': return parseOutput(value);
    case 'wam-policy-memory': return parseMemory(value);
    default: throw new TypeError(`not a policy attribute: ${attr}`);
  }
}
export function defaultPolicyValue(attr) {
  switch (attr) {
    case 'wam-policy-input': return 'all';
    case 'wam-policy-output': return autoOutput();
    case 'wam-policy-memory': return 'none';
    default: throw new TypeError(`not a policy attribute: ${attr}`);
  }
}
