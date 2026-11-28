// Section "Changes to the author's page".
import { isElement, subtreeNodes, subtreeElements, allElements, nodeDocument } from './dom.js';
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
          if (m === removed || removed.contains?.(m)) result.reasons.push({ code: 'must-remain', element: m });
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
 */
export function checkInsertedContent(root) {
  const violations = [];
  const provenance = new Set(['wam-provenance-source', 'wam-provenance-citation', 'wam-provenance-operation']);
  const walk = (n) => {
    if (isElement(n)) {
      if (n.localName === 'script') violations.push({ code: 'script-element', element: n });
      for (const a of n.getAttributeNames()) {
        if (/^on/i.test(a)) violations.push({ code: 'event-handler', element: n, attribute: a });
        if (ATTRIBUTES.includes(a.toLowerCase()) && !provenance.has(a.toLowerCase())) {
          violations.push({ code: 'wam-attribute', element: n, attribute: a });
        }
        if (/^\s*javascript:/i.test(n.getAttribute(a).replace(/[\t\n\r]/g, '')) && ['href', 'src', 'action', 'formaction', 'xlink:href', 'data'].includes(a.toLowerCase())) {
          violations.push({ code: 'javascript-url', element: n, attribute: a });
        }
      }
    }
    for (const c of n.childNodes) walk(c);
  };
  walk(root);
  return violations;
}

// ---- conditions after a change ------------------------------------------

const EMBEDDED = new Set(['img', 'video', 'audio', 'canvas', 'svg', 'iframe', 'object', 'embed', 'picture', 'input', 'select', 'textarea', 'meter', 'progress']);

/** "Not empty": non-whitespace text in the subtree, or the element/a descendant is embedded content or a form control. */
export function isNonEmpty(el) {
  return subtreeNodes(el).some((n) =>
    (n.nodeType === 3 && /[^\t\n\f\r ]/.test(n.data)) || (isElement(n) && EMBEDDED.has(n.localName)));
}

const inDocument = (el, doc) => el.isConnected && nodeDocument(el) === doc;

/**
 * Record the state needed to check the conditions after a change. Call before the change.
 * Elements are tracked by identity, so the change must be made in place.
 */
export function snapshotBeforeChange(document) {
  const els = allElements(document);
  const policy = getPagePolicy(document);
  const matches = (el, sel) => { try { return el.matches(sel); } catch { return false; } };
  return {
    document,
    required: els.filter(isRequired),
    requires: new Map(els.filter((e) => requiresIds(e).length).map((e) => [e, resolveRequires(e).map((r) => r.element)])),
    // for each dependency: elements that matched `requires`, with their scope at that time
    dependencies: policy.dependencies.map((d) => ({
      ...d,
      requiresBefore: els.filter((e) => matches(e, d.requires)).map((e) => ({ element: e, scope: scopeOf(e) })),
    })),
  };
}

/**
 * Check the three conditions that must hold after an in-page change.
 * @returns {{ok: boolean, violations: object[], reportOnly: boolean, enforced: boolean, mustRevert: boolean}}
 */
export function checkAfterChange(before, options = {}) {
  const doc = before.document;
  const reportOnly = options.reportOnly ?? getPagePolicy(doc).reportOnly;
  const violations = [];
  const bad = (condition, el, extra = {}) => {
    const kind = !inDocument(el, doc) ? 'missing' : 'empty';
    violations.push({ condition, kind, element: el, ...extra });
  };
  const ok = (el) => inDocument(el, doc) && isNonEmpty(el);

  // 1. required elements that were present are still present and not empty
  for (const r of before.required) if (!ok(r)) bad(1, r);

  // 2. wam-policy-requires: named elements still present and not empty
  const now = allElements(doc).filter((e) => requiresIds(e).length && inDocument(e, doc));
  for (const e of now) {
    const named = before.requires.has(e) ? before.requires.get(e) : resolveRequires(e).map((r) => r.element);
    const ids = requiresIds(e);
    named.forEach((t, i) => {
      // an ID that matched nothing before the change is not something the change removed
      if (!t) { if (!before.requires.has(e)) violations.push({ condition: 2, kind: 'missing', element: null, id: ids[i], holder: e }); }
      else if (!ok(t)) bad(2, t, { holder: e });
    });
  }

  // 3. dependencies: for each trigger still present, the `requires` elements of its scope are still present
  const matches = (el, sel) => { try { return el.matches(sel); } catch { return false; } };
  before.dependencies.forEach((dep, index) => {
    for (const t of allElements(doc)) {
      if (!matches(t, dep.trigger)) continue;
      const sc = scopeOf(t);
      for (const { element, scope } of dep.requiresBefore) {
        if (scope === sc && !ok(element)) bad(3, element, { trigger: t, constraint: index });
      }
    }
  });

  const refuse = violations.length > 0;
  return { ok: !refuse, violations, reportOnly, enforced: !reportOnly, mustRevert: refuse && !reportOnly };
}

/** Convenience: snapshot, run `change()`, check. */
export function checkChange(document, change, options) {
  const before = snapshotBeforeChange(document);
  change();
  return checkAfterChange(before, options);
}
