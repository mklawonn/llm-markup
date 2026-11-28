// Section "Changes to the author's page".
import { isElement, subtreeNodes, subtreeElements, allElements, nodeDocument, inSubtree, resolveId } from './dom.js';
import {
  pageGrants, isRequired, requiresIds, resolveRequires, scopeOf, policyDocument,
} from './effective.js';
import { getPagePolicy } from './combine.js';
import { isWamDocument } from './detect.js';
import { ATTRIBUTES } from './util.js';

export const OPERATIONS = Object.freeze(['annotate', 'reorder', 'add', 'fill', 'replace']);
const FORM_CONTROLS = new Set(['input', 'select', 'textarea', 'option']);

function isReportOnly(node, options) {
  return options?.reportOnly ?? getPagePolicy(policyDocument(node)).reportOnly;
}

/**
 * Decide whether an in-page operation is permitted.
 *
 * @param {{type: 'annotate'|'reorder'|'add'|'fill'|'replace', target: Element,
 *          touched?: Element[], removes?: Node[]}} op
 *   touched: for annotate, the other elements whose attributes or text are touched.
 *   removes: for replace, nodes the change would remove or replace (optional).
 * @param {{reportOnly?: boolean}} [options]
 * @returns {{permitted: boolean, wouldRefuse: boolean, reportOnly: boolean, applicable: boolean,
 *            reasons: object[], mustRemain: Element[]}}
 *   `wouldRefuse` is the result of the checks; `permitted` is whether the user
 *   agent may go ahead (always true in report-only mode).
 */
export function checkOperation(op, options = {}) {
  const { type, target } = op;
  if (!OPERATIONS.includes(type)) throw new TypeError(`unknown operation ${type}`);
  const reportOnly = isReportOnly(target, options);
  const result = { permitted: true, wouldRefuse: false, reportOnly, applicable: true, reasons: [], mustRemain: [] };
  if (!isWamDocument(policyDocument(target))) {
    return { ...result, applicable: false };
  }
  const need = (el, grant) => {
    if (!pageGrants(el).has(grant)) result.reasons.push({ code: 'missing-grant', element: el, grant });
  };
  switch (type) {
    case 'annotate':
      need(target, 'annotate');
      for (const t of op.touched ?? []) need(t, 'annotate');
      break;
    case 'reorder': need(target, 'reorder'); break;
    case 'add': need(target, 'add'); break;
    case 'fill':
      if (!FORM_CONTROLS.has(target.localName)) result.reasons.push({ code: 'not-form-control', element: target });
      need(target, 'fill');
      break;
    case 'replace': {
      need(target, 'replace');
      result.mustRemain = subtreeElements(target).slice(1).filter((d) => !pageGrants(d).has('replace'));
      for (const removed of op.removes ?? []) {
        for (const m of result.mustRemain) {
          if (inSubtree(m, removed)) result.reasons.push({ code: 'must-remain', element: m });
        }
      }
      break;
    }
  }
  result.wouldRefuse = result.reasons.length > 0;
  result.permitted = reportOnly ? true : !result.wouldRefuse;
  return result;
}

/**
 * Restrictions on content inserted under Add or Replace. Returns violations;
 * these apply in report-only mode too.
 * @param {Node} root a node or DocumentFragment holding the inserted content
 * @param {{target?: Element, removes?: Node[]}} [options]
 *   target: the element the content is inserted into; its tree is checked for ID reuse.
 *   removes: nodes the same change removes (their IDs may be reused).
 */
export function checkInsertedContent(root, options = {}) {
  const violations = [];
  const provenance = 'wam-provenance-operation';
  const removedIds = new Set();
  for (const r of options.removes ?? []) for (const n of subtreeNodes(r)) if (isElement(n) && n.id) removedIds.add(n);
  const seenIds = new Set();
  const walk = (n) => {
    if (isElement(n)) {
      if (n.localName === 'script') violations.push({ code: 'script-element', element: n });
      for (const a of n.getAttributeNames()) {
        if (/^on/i.test(a)) violations.push({ code: 'event-handler', element: n, attribute: a });
        if (ATTRIBUTES.includes(a.toLowerCase()) && a.toLowerCase() !== provenance) {
          violations.push({ code: 'wam-attribute', element: n, attribute: a });
        }
        if (/^\s*javascript:/i.test(n.getAttribute(a).replace(/[\t\n\r]/g, '')) && ['href', 'src', 'action', 'formaction', 'xlink:href', 'data'].includes(a.toLowerCase())) {
          violations.push({ code: 'javascript-url', element: n, attribute: a });
        }
      }
      const id = n.getAttribute('id');
      if (id) {
        const existing = options.target ? resolveId(options.target, id) : null;
        if (seenIds.has(id) || (existing && !removedIds.has(existing))) violations.push({ code: 'duplicate-id', element: n, id });
        seenIds.add(id);
      }
    }
    for (const c of n.childNodes) walk(c);
  };
  // Add and Replace insert elements as children of the target.
  if (root.nodeType === 11) {
    for (const c of root.childNodes) if (!isElement(c)) violations.push({ code: 'not-an-element', node: c });
  }
  walk(root);
  return violations;
}

// ---- conditions after a change ------------------------------------------

const inDocument = (el, doc) => el.isConnected && nodeDocument(el) === doc;
const matchesSafe = (el, sel) => { try { return el.matches(sel); } catch { return false; } };

/** An element is emptied by a change if it had child nodes before and has none after. */
function emptiedSince(rec, doc) {
  return rec.hadChildren && rec.element.childNodes.length === 0 && inDocument(rec.element, doc);
}

const track = (el) => ({ element: el, hadChildren: el.childNodes.length > 0 });

/**
 * Record the state needed to check the conditions after a change. Call before the change.
 * Elements are tracked by identity, so the change must be made in place.
 * @param {Document} document
 * @param {{annotate?: Element}} [opts] annotate: the target of an Annotate operation about to be made
 */
export function snapshotBeforeChange(document, opts = {}) {
  const els = allElements(document);
  const policy = getPagePolicy(document);
  const selectors = [...policy.blockSelectors, ...policy.dependencies.flatMap((d) => [d.trigger, d.requires])];
  const snap = {
    document,
    required: els.filter(isRequired).map(track),
    // named elements, as resolved before the change
    requires: els.filter((e) => requiresIds(e).length).map((e) => ({
      holder: e, named: resolveRequires(e).map((r) => r.element).filter(Boolean).map(track),
    })),
    // pairs that matched trigger and requires of one constraint with the same scope, before the change
    dependencyPairs: [],
    selectorState: new Map(els.map((e) => [e, selectors.map((sel) => matchesSafe(e, sel))])),
    selectors,
  };
  policy.dependencies.forEach((d, index) => {
    const triggers = els.filter((e) => matchesSafe(e, d.trigger));
    const reqs = els.filter((e) => matchesSafe(e, d.requires));
    for (const t of triggers) for (const r of reqs) {
      if (scopeOf(t) === scopeOf(r)) snap.dependencyPairs.push({ constraint: index, trigger: t, other: track(r) });
    }
  });
  if (opts.annotate) snap.annotate = { element: opts.annotate, text: opts.annotate.textContent };
  return snap;
}

/**
 * Check the three conditions that must hold after an in-page change.
 * @returns {{ok: boolean, violations: object[], reportOnly: boolean, enforced: boolean, mustRevert: boolean}}
 */
export function checkAfterChange(before, options = {}) {
  const doc = before.document;
  const reportOnly = options.reportOnly ?? getPagePolicy(doc).reportOnly;
  const violations = [];
  const check = (condition, rec, extra = {}) => {
    if (!inDocument(rec.element, doc)) violations.push({ condition, kind: 'missing', element: rec.element, ...extra });
    else if (emptiedSince(rec, doc)) violations.push({ condition, kind: 'emptied', element: rec.element, ...extra });
  };
  // 1. required elements that were present are still present and were not emptied
  for (const r of before.required) check(1, r);
  // 2. wam-policy-requires: elements named before are still present and were not emptied
  for (const { holder, named } of before.requires) {
    if (!inDocument(holder, doc)) continue;
    for (const n of named) check(2, n, { holder });
  }
  // 3. dependencies: pairs matched before; if the trigger is still present, so is the other element
  for (const p of before.dependencyPairs) {
    if (inDocument(p.trigger, doc)) check(3, p.other, { trigger: p.trigger, constraint: p.constraint });
  }
  const refuse = violations.length > 0;
  return { ok: !refuse, violations, reportOnly, enforced: !reportOnly, mustRevert: refuse && !reportOnly };
}

/**
 * Limits of Annotate that can be checked on the result: the text of the target is unchanged, and no element
 * starts or stops matching a selector list of the constraints. Always enforced (not part of report-only).
 * Needs `snapshotBeforeChange(document, {annotate: target})`.
 */
export function checkAnnotateResult(before) {
  const violations = [];
  const { element, text } = before.annotate;
  if (element.textContent !== text) violations.push({ code: 'text-changed', element });
  for (const e of allElements(before.document)) {
    const now = before.selectors.map((sel) => matchesSafe(e, sel));
    const was = before.selectorState.get(e) ?? before.selectors.map(() => false); // a new element matched nothing before
    if (now.some((v, i) => v !== was[i])) violations.push({ code: 'selector-match-changed', element: e });
  }
  return violations;
}

/** Convenience: snapshot, run `change()`, check. */
export function checkChange(document, change, options) {
  const before = snapshotBeforeChange(document);
  change();
  return checkAfterChange(before, options);
}
