// Small helpers shared by the modules. Plain JS, no DOM dependency.

const ASCII_WS = /[\t\n\f\r ]+/;

/** Split on ASCII whitespace, dropping empty strings. */
export function splitAsciiWhitespace(value) {
  return String(value).split(ASCII_WS).filter((s) => s !== '');
}

/** Strip leading and trailing ASCII whitespace. */
export function trimAscii(s) { return String(s).replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, ''); }

/** ASCII-only lowercase (leaves non-ASCII letters alone). */
export function asciiLower(s) {
  return String(s).replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));
}

export const ATTRIBUTES = Object.freeze([
  'wam-policy-input',
  'wam-policy-output',
  'wam-policy-memory',
  'wam-policy-requires',
  'wam-intent-importance',
  'wam-intent-category',
  'wam-intent-description',
  'wam-provenance-source',
  'wam-provenance-citation',
  'wam-provenance-operation',
]);

export const POLICY_ATTRIBUTES = Object.freeze([
  'wam-policy-input',
  'wam-policy-output',
  'wam-policy-memory',
]);
