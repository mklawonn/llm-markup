// Section "Effective policy" plus the node-level helpers the later sections need.
import {
  parsePolicyValue, tighten, parseImportance, parseRequires, parseCategories,
} from './attributes.js';
import { POLICY_ATTRIBUTES } from './util.js';
import {
  isElement, signalParent, signalAncestors, signalRoot, nodeDocument,
  containerElementOf, resolveId, isSectioningContent,
} from './dom.js';
import { getPagePolicy } from './combine.js';
import { isWamDocument } from './detect.js';

const SOURCE = 'wam-provenance-source';

/** The Document whose page-level policy governs `node`: the node document of its signal root. */
export function policyDocument(node) { return nodeDocument(signalRoot(node)); }

/** Is `node` within third-party content? (same document only: signal ancestors) */
export function isWithinThirdParty(node) {
  for (const a of signalAncestors(node)) if (a.hasAttribute(SOURCE)) return true;
  return false;
}

/** Is `node` third-party content: has the source attribute, is within third-party content, or is in a document whose container is third-party content. */
export function isThirdPartyContent(node) {
  if (isElement(node) && node.hasAttribute(SOURCE)) return true;
  if (isWithinThirdParty(node)) return true;
  const container = containerElementOf(policyDocument(node));
  return !!container && isThirdPartyContent(container);
}

/**
 * Value of a WAM attribute on `el`, or null when absent. Attributes other than
 * the three policy attributes are ignored (treated as absent) inside third-party content.
 */
export function getAttr(el, name) {
  if (!isElement(el) || !el.hasAttribute(name)) return null;
  if (!POLICY_ATTRIBUTES.includes(name) && isWithinThirdParty(el)) return null;
  return el.getAttribute(name);
}

/** categories of a node: its own labels (if element) plus those of its signal ancestors. Lowercased, de-duplicated. */
export function categoriesOf(node) {
  const labels = [];
  for (const n of [node, ...signalAncestors(node)]) {
    const v = getAttr(n, 'wam-intent-category');
    if (v !== null) labels.push(...parseCategories(v));
  }
  return [...new Set(labels)];
}

/** inherited policy of a node for a policy attribute. */
export function inheritedPolicy(node, attr) {
  const parent = signalParent(node);
  const inherited = parent
    ? inheritedPolicy(parent, attr)
    : getPagePolicy(policyDocument(node)).defaults[attr];
  if (!isElement(node) || !node.hasAttribute(attr)) return inherited;
  const own = parsePolicyValue(attr, node.getAttribute(attr));
  if (isWithinThirdParty(node)) return tighten(attr, inherited, own);
  return own;
}

function matchesSafe(el, selector) {
  try { return el.matches(selector); } catch { return false; }
}

/** effective policy of a node for a policy attribute. */
export function effectivePolicy(node, attr) {
  let value = inheritedPolicy(node, attr);
  const doc = policyDocument(node);
  const page = getPagePolicy(doc);
  if (attr === 'wam-policy-input') {
    for (const n of [node, ...signalAncestors(node)]) {
      if (isElement(n) && page.blockSelectors.some((s) => matchesSafe(n, s))) { value = 'none'; break; }
    }
  }
  const cats = categoriesOf(node);
  for (const { label, rules } of page.categoryRules) {
    if (cats.includes(label) && attr in rules) value = tighten(attr, value, rules[attr]);
  }
  const container = containerElementOf(doc);
  if (container && isWamDocument(container.ownerDocument)) {
    value = tighten(attr, value, effectivePolicy(container, attr));
  }
  if (page.unusable && attr === 'wam-policy-input') value = 'none';
  return value;
}

export const effectiveInput = (n) => effectivePolicy(n, 'wam-policy-input');
export const effectiveOutput = (n) => effectivePolicy(n, 'wam-policy-output');
export const effectiveMemory = (n) => effectivePolicy(n, 'wam-policy-memory');

export const isWithheld = (n) => effectiveInput(n) === 'none';
/** exact: not withheld and derived-replaceable false */
export const isExact = (n) => !isWithheld(n) && !effectiveOutput(n).replaceable;
/** replaceable: not withheld and derived-replaceable true */
export const isReplaceable = (n) => !isWithheld(n) && effectiveOutput(n).replaceable;
/** page grants of a node: empty when withheld. */
export function pageGrants(n) { return isWithheld(n) ? new Set() : new Set(effectiveOutput(n).grants); }

// ---- importance, requires, citation, scope, units -----------------------

/** importance of an element, honoring third-party ignoring; absent => normal. */
export function importanceOf(el) {
  const v = getAttr(el, 'wam-intent-importance');
  return v === null ? 'normal' : parseImportance(v);
}
export const isRequired = (el) => isElement(el) && importanceOf(el) === 'critical';

/** IDs named by wam-policy-requires (empty when ignored/absent). */
export function requiresIds(el) {
  const v = getAttr(el, 'wam-policy-requires');
  return v === null ? [] : parseRequires(v);
}

/** Resolve the IDs of wam-policy-requires: [{id, element|null}]. */
export function resolveRequires(el) {
  return requiresIds(el).map((id) => ({ id, element: resolveId(el, id) }));
}

/** effective citation: wam-provenance-citation of the nearest of node and signal ancestors that has it, or null. */
export function effectiveCitation(node) {
  for (const n of [node, ...signalAncestors(node)]) {
    const v = getAttr(n, 'wam-provenance-citation');
    if (v !== null) return v;
  }
  return null;
}

/** scope of an element: nearest signal ancestor that is sectioning content, else document element of the signal root's node document. */
export function scopeOf(el) {
  for (const a of signalAncestors(el)) if (isSectioningContent(a)) return a;
  return nodeDocument(signalRoot(el)).documentElement;
}

/** unit root: has wam-policy-output; or has a category with a category rule giving output; or is the document element. */
export function isUnitRoot(el) {
  if (!isElement(el)) return false;
  if (el.hasAttribute('wam-policy-output')) return true;
  const own = getAttr(el, 'wam-intent-category');
  if (own !== null) {
    const rules = getPagePolicy(policyDocument(el)).categoryRules;
    const labels = parseCategories(own);
    if (rules.some((r) => labels.includes(r.label) && 'wam-policy-output' in r.rules)) return true;
  }
  return el === nodeDocument(el).documentElement;
}

/** exact unit of an exact node: nearest of the node (if element) and its signal ancestors that is a unit root. */
export function exactUnit(node) {
  for (const n of [node, ...signalAncestors(node)]) if (isUnitRoot(n)) return n;
  return null;
}
