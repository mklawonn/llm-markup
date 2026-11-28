// Section "The WAM-Policy header field".
import { parseDictionary, Token } from 'structured-headers';
import { parseInput, parsePageDefaultOutput, parseMemory, exactOutput } from './attributes.js';

/**
 * Parsed form of one source of page-level policy (header or policy file).
 * @typedef {Object} PolicySource
 * @property {'header'|'file'} kind
 * @property {boolean} usable            false only for an unusable policy file
 * @property {Object} defaults           subset of {'wam-policy-input','wam-policy-output','wam-policy-memory'}
 * @property {Object} constraints        {blockSelectors:string[], categoryRules:{label,rules}[], dependencies:{trigger,requires}[]}
 * @property {string[]} reportTo
 * @property {boolean} reportOnly
 */

export function emptySource(kind) {
  return {
    kind,
    usable: true,
    defaults: {},
    constraints: { blockSelectors: [], categoryRules: [], dependencies: [] },
    reportTo: [],
    reportOnly: false,
  };
}

function isToken(x) { return x instanceof Token; }

function tokenText(item) {
  // Returns the token's text if item is a Token in lowercase, else null (not allowed).
  if (!isToken(item)) return null;
  return item.value === item.value.toLowerCase() ? item.value : null;
}

/**
 * Parse the value of a WAM-Policy field. `value` is the field value (multiple
 * field lines already joined with ", " as RFC 9651 says; an array is joined here).
 *
 * @param {string|string[]} value
 * @param {string} [baseURL] document URL used to resolve the `policy` member
 * @returns {PolicySource & {parsed: boolean, policyUrl: (string|null)}}
 */
export function parseWamPolicyHeader(value, baseURL) {
  const src = emptySource('header');
  src.parsed = true;
  src.policyUrl = null;
  const text = Array.isArray(value) ? value.join(', ') : value;
  let dict;
  try {
    dict = parseDictionary(String(text));
  } catch {
    // Unparseable: none / exact / none, and nothing else.
    src.parsed = false;
    src.defaults = {
      'wam-policy-input': 'none',
      'wam-policy-output': exactOutput(),
      'wam-policy-memory': 'none',
    };
    return src;
  }

  const member = (key) => (dict.has(key) ? dict.get(key) : null); // [value, params] | null

  // input / memory: Token expected; wrong type => value not allowed.
  for (const [key, attr, parse, bad] of [
    ['input', 'wam-policy-input', parseInput, 'none'],
    ['memory', 'wam-policy-memory', parseMemory, 'none'],
  ]) {
    const m = member(key);
    if (!m) continue;
    const t = tokenText(m[0]);
    src.defaults[attr] = t === null ? bad : parse(t);
  }

  // output: Token, or Inner List of Tokens (read as a list of grants).
  const out = member('output');
  if (out) {
    const v = out[0];
    if (Array.isArray(v)) {
      const parts = v.map(([item]) => tokenText(item));
      src.defaults['wam-policy-output'] = parts.some((p) => p === null)
        ? exactOutput()
        : parsePageDefaultOutput(parts.join(' '));
    } else {
      const t = tokenText(v);
      src.defaults['wam-policy-output'] = t === null ? exactOutput() : parsePageDefaultOutput(t);
    }
  }

  // policy / report-to: String; wrong type => key ignored.
  const pol = member('policy');
  if (pol && typeof pol[0] === 'string') {
    try { src.policyUrl = new URL(pol[0], baseURL).href; } catch { src.policyUrl = pol[0]; }
  }
  const rep = member('report-to');
  if (rep && typeof rep[0] === 'string') src.reportTo.push(rep[0]);
  const ro = member('report-only');
  if (ro && typeof ro[0] === 'boolean') src.reportOnly = ro[0];
  return src;
}
