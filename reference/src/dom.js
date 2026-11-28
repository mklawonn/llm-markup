// Tree helpers over standard DOM interfaces: signal parent / ancestors / root,
// containers, template-contents registry, subtree enumeration.

const ELEMENT = 1;
const DOCUMENT = 9;
const FRAGMENT = 11;

export const isElement = (n) => !!n && n.nodeType === ELEMENT;

// ---- template contents -------------------------------------------------
// The DOM exposes no way to get from a template's content fragment back to its
// template element (DocumentFragment host is internal for template contents).
// So the host is recorded when the tree is indexed.
const templateHosts = new WeakMap();

/** Register every <template> under `root` (recursively, incl. open shadow trees and nested template contents). */
export function indexTemplates(root) {
  const visit = (node) => {
    if (isElement(node) && node.localName === 'template' && node.content) {
      templateHosts.set(node.content, node);
      visit(node.content);
    }
    if (isElement(node) && node.shadowRoot) visit(node.shadowRoot);
    for (const c of node.childNodes) visit(c);
  };
  visit(root);
}

/** Host of a DocumentFragment: shadow root host, or registered template element. */
function fragmentHost(frag) {
  if (frag.host) return frag.host; // ShadowRoot
  return templateHosts.get(frag) ?? null;
}

// ---- signal tree -------------------------------------------------------

/** signal parent: parent if element; else host of parent if parent is a DocumentFragment with host; else null. */
export function signalParent(node) {
  const p = node.parentNode;
  if (!p) return null;
  if (p.nodeType === ELEMENT) return p;
  if (p.nodeType === FRAGMENT) return fragmentHost(p);
  return null;
}

export function signalAncestors(node) {
  const out = [];
  for (let p = signalParent(node); p; p = signalParent(p)) out.push(p);
  return out;
}

export function signalRoot(node) {
  let n = node;
  for (let p = signalParent(n); p; p = signalParent(n)) n = p;
  return n;
}

export const nodeDocument = (node) => (node.nodeType === DOCUMENT ? node : node.ownerDocument);

// ---- frames ------------------------------------------------------------
const containerOverrides = new WeakMap();

/** Override (or supply, e.g. for cross-origin frames) the container element of a Document. */
export function setContainerElement(document, element) { containerOverrides.set(document, element); }

/** container element: override, else window.frameElement, else null. */
export function containerElementOf(document) {
  if (containerOverrides.has(document)) return containerOverrides.get(document);
  try { return document.defaultView?.frameElement ?? null; } catch { return null; }
}

// ---- enumeration -------------------------------------------------------

/** Signal children: light children, open shadow root children, and template contents. */
function childrenOf(node) {
  const out = [...node.childNodes];
  if (isElement(node) && node.shadowRoot) out.push(...node.shadowRoot.childNodes);
  if (isElement(node) && node.localName === 'template' && node.content) out.push(...node.content.childNodes);
  return out;
}

/** Nodes of the signal subtree of `node`, itself first (light, open shadow and template contents). */
export function subtreeNodes(node) {
  const out = [];
  const visit = (n) => { out.push(n); for (const c of childrenOf(n)) visit(c); };
  visit(node);
  return out;
}

export function subtreeElements(node) { return subtreeNodes(node).filter(isElement); }

/** All elements of a document, including open shadow trees and template contents. */
export function allElements(document) {
  return document.documentElement ? subtreeElements(document.documentElement) : [];
}

export function inSubtree(node, root) {
  for (let n = node; n; n = signalParent(n)) if (n === root) return true;
  return false;
}

/** First element with the given ID in the tree (node tree) of `el`'s root. */
export function resolveId(el, id) {
  const root = el.getRootNode();
  const find = (n) => {
    if (isElement(n) && n.getAttribute('id') === id) return n;
    for (const c of n.childNodes) { const r = find(c); if (r) return r; }
    return null;
  };
  return id === '' ? null : find(root);
}

const SECTIONING = new Set(['article', 'aside', 'nav', 'section']);
export const isSectioningContent = (el) =>
  isElement(el) && el.namespaceURI === 'http://www.w3.org/1999/xhtml' && SECTIONING.has(el.localName);
