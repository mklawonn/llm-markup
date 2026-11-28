// Section "Policy files".
import { parseInput, parseOutput, parsePageDefaultOutput, parseMemory } from './attributes.js';
import { emptySource } from './header.js';

const POLICY_ATTRS = ['wam-policy-input', 'wam-policy-output', 'wam-policy-memory'];

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Build a selector validator from any Document (standard DOM only). */
export function makeSelectorValidator(document) {
  const frag = document.createDocumentFragment();
  return (selector) => {
    try { frag.querySelector(selector); return true; } catch { return false; }
  };
}

function unusable(reason) {
  const s = emptySource('file');
  s.usable = false;
  s.unusableReason = reason;
  return s;
}

function readAttrObject(obj, where) {
  // obj has any of the three attribute members, each a string.
  const out = {};
  for (const a of POLICY_ATTRS) {
    if (!has(obj, a)) continue;
    if (typeof obj[a] !== 'string') throw new Error(`${where}.${a} must be a string`);
    out[a] = obj[a];
  }
  return out;
}

/**
 * Parse a policy file.
 *
 * @param {string|null} text  the file body; null means it could not be fetched
 * @param {{isValidSelector?: (s: string) => boolean, document?: Document}} [opts]
 *        a selector validator, or a Document to build one from. Without either,
 *        selectors are not validated.
 * @returns {import('./header.js').PolicySource} with usable=false when unusable
 */
export function parsePolicyFile(text, opts = {}) {
  if (text === null || text === undefined) return unusable('cannot be fetched');
  const valid = opts.isValidSelector ?? (opts.document ? makeSelectorValidator(opts.document) : () => true);
  let json;
  try { json = JSON.parse(text); } catch { return unusable('invalid JSON'); }
  if (!isObject(json)) return unusable('top-level value is not an object');

  const src = emptySource('file');
  try {
    if (has(json, 'defaults')) {
      if (!isObject(json.defaults)) throw new Error('defaults must be an object');
      const d = readAttrObject(json.defaults, 'defaults');
      if (has(d, 'wam-policy-input')) src.defaults['wam-policy-input'] = parseInput(d['wam-policy-input']);
      if (has(d, 'wam-policy-output')) src.defaults['wam-policy-output'] = parsePageDefaultOutput(d['wam-policy-output']);
      if (has(d, 'wam-policy-memory')) src.defaults['wam-policy-memory'] = parseMemory(d['wam-policy-memory']);
    }
    if (has(json, 'constraints')) {
      const c = json.constraints;
      if (!isObject(c)) throw new Error('constraints must be an object');
      if (has(c, 'block-selectors')) {
        const bs = c['block-selectors'];
        if (!Array.isArray(bs) || bs.some((s) => typeof s !== 'string')) throw new Error('block-selectors must be an array of strings');
        for (const s of bs) if (!valid(s)) throw new Error(`unparseable selector: ${s}`);
        src.constraints.blockSelectors.push(...bs);
      }
      if (has(c, 'category-rules')) {
        const cr = c['category-rules'];
        if (!isObject(cr)) throw new Error('category-rules must be an object');
        for (const label of Object.keys(cr)) {
          if (!isObject(cr[label])) throw new Error(`category rule ${label} must be an object`);
          const r = readAttrObject(cr[label], `category-rules.${label}`);
          const rules = {};
          if (has(r, 'wam-policy-input')) rules['wam-policy-input'] = parseInput(r['wam-policy-input']);
          if (has(r, 'wam-policy-output')) rules['wam-policy-output'] = parseOutput(r['wam-policy-output']);
          if (has(r, 'wam-policy-memory')) rules['wam-policy-memory'] = parseMemory(r['wam-policy-memory']);
          // Labels are matched ASCII case-insensitively like other tokens.
          src.constraints.categoryRules.push({ label: label.replace(/[A-Z]/g, (ch) => ch.toLowerCase()), rules });
        }
      }
      if (has(c, 'dependencies')) {
        const dep = c.dependencies;
        if (!Array.isArray(dep)) throw new Error('dependencies must be an array');
        for (const d of dep) {
          if (!isObject(d) || typeof d.trigger !== 'string' || typeof d.requires !== 'string') {
            throw new Error('each dependency needs string members trigger and requires');
          }
          if (!valid(d.trigger) || !valid(d.requires)) throw new Error('unparseable selector in dependency');
          src.constraints.dependencies.push({ trigger: d.trigger, requires: d.requires });
        }
      }
    }
    if (has(json, 'report-to')) {
      if (typeof json['report-to'] !== 'string') throw new Error('report-to must be a string');
      src.reportTo.push(json['report-to']);
    }
    if (has(json, 'report-only')) {
      if (typeof json['report-only'] !== 'boolean') throw new Error('report-only must be a boolean');
      src.reportOnly = json['report-only'];
    }
  } catch (e) {
    return unusable(e.message);
  }
  return src;
}
