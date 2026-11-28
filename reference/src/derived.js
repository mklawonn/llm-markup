// Sections "Derived output": exact units, obligations, and checking an output.
import {
  isElement, signalAncestors, subtreeNodes, allElements, inSubtree,
} from './dom.js';
import {
  isWithheld, isExact, isReplaceable, isRequired, resolveRequires, scopeOf,
  exactUnit, effectiveCitation, isThirdPartyContent,
} from './effective.js';
import { getPagePolicy } from './combine.js';
import { ATTRIBUTES } from './util.js';

// ---- segments ------------------------------------------------------------
/** An exact inclusion of one element. */
export const exactInclusion = (element) => ({ type: 'exact', element });
/** A generated segment that represents zero or more source elements. */
export const generatedSegment = (...represents) => ({ type: 'generated', represents: represents.flat() });

// ---- "given to the model" ----------------------------------------------------

const OWN_CONTENT_ELEMENTS = new Set(['input', 'select', 'textarea', 'option', 'img', 'video', 'audio', 'canvas', 'svg', 'picture', 'object', 'embed', 'iframe']);

/**
 * Does the node have own content? Text nodes: non-empty data. Elements: an attribute other than the
 * attributes defined by the spec (those are metadata), or a form control / media element.
 * Pseudo-element content cannot be known from the DOM and is ignored.
 */
export function hasOwnContent(node) {
  if (node.nodeType === 3) return node.data.length > 0;
  if (!isElement(node)) return false;
  if (OWN_CONTENT_ELEMENTS.has(node.localName)) return true;
  return node.getAttributeNames().some((a) => !ATTRIBUTES.includes(a.toLowerCase()));
}

const ownGiven = (given) => [...given].filter(hasOwnContent);

/** All nodes in the signal subtrees of `elements` that are not withheld: what a user agent giving those elements to a model gives. */
export function givenNodesOf(elements) {
  const out = new Set();
  for (const el of elements) for (const n of subtreeNodes(el)) if (!isWithheld(n)) out.add(n);
  return out;
}

/** Is the node in the contents of a <template> element (a non-shadow DocumentFragment is its root)? */
function inTemplateContents(node) {
  let n = node;
  while (n.parentNode) n = n.parentNode;
  return n.nodeType === 11 && !n.host;
}

/** An element is given in full if every non-withheld node in its signal subtree that has own content, outside template contents, is given. */
export function isGivenInFull(el, given) {
  return subtreeNodes(el).every((n) => isWithheld(n) || !hasOwnContent(n) || inTemplateContents(n) || given.has(n));
}
export const isGivenElement = isGivenInFull;

// ---- used / carried ------------------------------------------------------------

function markUsed(used, el, { descendants }) {
  used.add(el);
  for (const a of signalAncestors(el)) used.add(a);
  if (descendants) for (const n of subtreeNodes(el)) if (isElement(n)) used.add(n);
}

/** Elements that are used in an output (before taking obligation-carried elements into account). */
export function usedElements(given, inclusions = []) {
  const used = new Set();
  for (const n of ownGiven(given)) {
    if (isElement(n)) used.add(n);
    for (const a of signalAncestors(n)) used.add(a);
  }
  for (const e of inclusions) markUsed(used, e, { descendants: true });
  return used;
}

/** Is `el` or one of its signal ancestors an exact inclusion? */
export function coveredByInclusion(el, inclusions) {
  const set = inclusions instanceof Set ? inclusions : new Set(inclusions);
  return [el, ...signalAncestors(el)].some((a) => set.has(a));
}

/** Is T carried in the output described by `segments`? */
export function isCarried(T, given, segments) {
  if (isWithheld(T)) return false;
  const inclusions = segments.filter((s) => s.type === 'exact').map((s) => s.element);
  if (coveredByInclusion(T, inclusions)) return true;
  const nodes = subtreeNodes(T).filter((n) => !isWithheld(n));
  return nodes.every((n) => isReplaceable(n))
    && isGivenInFull(T, given)
    && segments.some((s) => s.type === 'generated' && s.represents.includes(T));
}

const matchesSafe = (el, sel) => { try { return el.matches(sel); } catch { return false; } };

/**
 * Which elements must be carried, given the nodes given to the model (and
 * optionally exact inclusions already chosen)? Applies obligations 3, 4 and 5
 * repeatedly until nothing more is needed.
 *
 * @param {Document} document
 * @param {Set<Node>|Node[]} given
 * @param {{inclusions?: Element[]}} [opts]
 * @returns {{elements: Map<Element, {obligation: number, via: (Element|null), id?: string}[]>,
 *            exactOnly: Set<Element>, unmet: object[], used: Set<Element>}}
 *   exactOnly: elements that can only be carried by exact inclusion (their
 *   subtree has an exact node). unmet: obligations that cannot be met.
 */
export function requiredCarried(document, given, opts = {}) {
  const givenSet = given instanceof Set ? given : new Set(given);
  const els = allElements(document);
  const policy = getPagePolicy(document);
  const used = usedElements(givenSet, opts.inclusions ?? []);
  const elements = new Map();
  const unmet = [];
  const unmetKeys = new Set();

  const addUnmet = (rec) => {
    const key = `${rec.obligation}|${rec.reason}|${rec.element ?? ''}|${rec.id ?? ''}|${rec.via ?? ''}`;
    if (unmetKeys.has(key)) return false;
    unmetKeys.add(key);
    unmet.push(rec);
    return true;
  };
  let changed;
  const need = (el, obligation, via, id) => {
    if (isWithheld(el)) { addUnmet({ obligation, reason: 'withheld', element: el, via }); return; }
    const reasons = elements.get(el);
    if (reasons) {
      if (!reasons.some((r) => r.obligation === obligation && r.via === via)) reasons.push({ obligation, via, id });
      return;
    }
    elements.set(el, [{ obligation, via, id }]);
    markUsed(used, el, { descendants: true }); // a carried element is used
    changed = true;
  };

  do {
    changed = false;
    // Obligation 1, for nodes given (carrying an element does not give it to the model, so it does not
    // trigger obligation 1): the exact unit of an exact node, or one of its signal ancestors, is an exact inclusion.
    for (const n of ownGiven(givenSet)) {
      if (n.nodeType === 9 || n.nodeType === 11 || isWithheld(n) || !isExact(n)) continue;
      const u = exactUnit(n);
      if (!u) addUnmet({ obligation: 1, reason: 'no-exact-unit', element: n, via: null });
      else need(u, 1, null);
    }
    for (const r of els.filter(isRequired)) if (used.has(scopeOf(r))) need(r, 3, scopeOf(r));
    for (const e of els) {
      if (!used.has(e)) continue;
      for (const { id, element } of resolveRequires(e)) {
        if (!element) addUnmet({ obligation: 4, reason: 'no-such-id', element: null, via: e, id });
        else need(element, 4, e, id);
      }
    }
    policy.dependencies.forEach((d) => {
      const triggers = els.filter((e) => used.has(e) && matchesSafe(e, d.trigger));
      if (!triggers.length) return;
      const reqs = els.filter((e) => matchesSafe(e, d.requires));
      for (const t of triggers) for (const r of reqs) if (scopeOf(r) === scopeOf(t)) need(r, 5, t);
    });
  } while (changed);

  const exactOnly = new Set();
  for (const el of elements.keys()) {
    if (subtreeNodes(el).some((n) => isExact(n))) exactOnly.add(el);
  }
  return { elements, exactOnly, unmet, used };
}

// ---- checking an output --------------------------------------------------------

/** Elements in the subtree of `el` that are third-party (have the source attribute or are within third-party content), topmost only, skipping withheld ones. */
function thirdPartyIn(el) {
  const flagged = new Set();
  for (const n of subtreeNodes(el)) {
    if (!isElement(n) || isWithheld(n)) continue;
    if (isThirdPartyContent(n)) flagged.add(n);
  }
  return [...flagged].filter((n) => !signalAncestors(n).some((a) => flagged.has(a) && inSubtree(a, el)));
}

/**
 * Check a derived output against obligations 1 to 7.
 *
 * @param {Document} document
 * @param {Set<Node>|Node[]} given  nodes given to the model
 * @param {({type:'exact', element: Element}|{type:'generated', represents: Element[]})[]} segments
 * @param {{reportOnly?: boolean}} [options]
 * @returns {{violations: object[], blocking: object[], presentation: {citations: object[], thirdParty: object[]},
 *            reportOnly: boolean, required: ReturnType<typeof requiredCarried>}}
 *   violations: obligations 1 to 5 that the output violates (plus input-rule
 *   violations with obligation null). blocking: those the user agent must act
 *   on; empty in report-only mode. presentation: what the output must present
 *   for obligations 6 and 7 (cannot be checked from segments).
 */
export function checkObligations(document, given, segments, options = {}) {
  const givenSet = given instanceof Set ? given : new Set(given);
  const reportOnly = options.reportOnly ?? getPagePolicy(document).reportOnly;
  const inclusions = segments.filter((s) => s.type === 'exact').map((s) => s.element);
  const incSet = new Set(inclusions);
  const violations = [];
  const add = (obligation, kind, element, extra = {}) => violations.push({ obligation, kind, element, ...extra });

  // Input rule: withheld content is never in model input nor in the output.
  for (const n of givenSet) if (isWithheld(n) && hasOwnContent(n)) add(null, 'withheld-given', n);
  for (const e of inclusions) if (isWithheld(e)) add(null, 'withheld-included', e);
  for (const s of segments) if (s.type === 'generated') for (const e of s.represents) if (isWithheld(e)) add(null, 'withheld-represented', e);

  const req = requiredCarried(document, givenSet, { inclusions });

  // 1. Exact content that is given (or carried) is included: the unit or one of its signal ancestors.
  for (const [el, reasons] of req.elements) {
    // an element that is also required to be carried (3 to 5) is reported once, as not carried
    if (reasons.some((r) => r.obligation === 1) && !reasons.some((r) => r.obligation >= 3) && !coveredByInclusion(el, incSet)) add(1, 'not-included', el);
  }

  // 2. Exact units are not cut.
  for (const e of inclusions) {
    if (isWithheld(e)) continue;
    const exactNodes = subtreeNodes(e).filter((n) => !isWithheld(n) && isExact(n));
    const isUnitOfSome = exactNodes.some((n) => exactUnit(n) === e);
    const mustCarry = isRequired(e) || (req.elements.get(e) ?? []).some((r) => r.obligation >= 3);
    const nothingCut = exactNodes.every((n) => { const u = exactUnit(n); return u && inSubtree(u, e); });
    if (!(isUnitOfSome || mustCarry || nothingCut)) add(2, 'cut', e);
  }

  // 3, 4, 5. Required content, named companions and dependencies are carried.
  for (const [el, reasons] of req.elements) {
    if (!reasons.some((r) => r.obligation >= 3) || isCarried(el, givenSet, segments)) continue;
    const seen = new Set();
    for (const r of reasons) {
      if (r.obligation < 3 || seen.has(r.obligation)) continue;
      seen.add(r.obligation);
      add(r.obligation, 'not-carried', el, { via: r.via, exactOnly: req.exactOnly.has(el) });
    }
  }
  for (const u of req.unmet) add(u.obligation, 'cannot-be-met', u.element, { reason: u.reason, via: u.via, id: u.id });

  // 6 and 7: what the output has to present.
  const citations = [];
  const thirdParty = [];
  for (const e of inclusions) {
    const c = effectiveCitation(e);
    if (c !== null) citations.push({ obligation: 6, element: e, citation: c });
    for (const t of thirdPartyIn(e)) thirdParty.push({ obligation: 7, element: t, segment: 'exact', via: e });
  }
  for (const s of segments) {
    if (s.type !== 'generated') continue;
    for (const r of s.represents) for (const t of thirdPartyIn(r)) thirdParty.push({ obligation: 7, element: t, segment: 'generated', via: r });
  }

  return {
    violations,
    // report-only mode suspends obligations 1 to 5 only; the input rule still blocks
    blocking: reportOnly ? violations.filter((v) => v.obligation === null) : violations,
    presentation: {
      citations,
      thirdParty,
      // obligations 6 and 7 always apply, report-only or not
      enforced: { citations: true, thirdParty: true },
    },
    reportOnly,
    required: req,
  };
}

/** Convenience: every non-withheld node of a document. */
export function allNonWithheldNodes(document) {
  return givenNodesOf([document.documentElement]);
}
