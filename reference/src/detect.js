// Section "Terminology": WAM document.
import { ATTRIBUTES, splitAsciiWhitespace, asciiLower } from './util.js';
import { isElement, containerElementOf } from './dom.js';
import { getPagePolicy } from './combine.js';

/** Policy links: <link> children of <head> whose rel includes `wam-policy`. */
export function findPolicyLinks(document) {
  const head = document.head;
  if (!head) return [];
  return [...head.children].filter((l) => l.localName === 'link' &&
    splitAsciiWhitespace(l.getAttribute('rel') ?? '').map(asciiLower).includes('wam-policy'));
}

function hasAnyWamAttribute(root) {
  const visit = (n) => {
    if (isElement(n)) {
      if (ATTRIBUTES.some((a) => n.hasAttribute(a))) return true;
      if (n.shadowRoot && visit(n.shadowRoot)) return true;
      if (n.localName === 'template' && n.content && visit(n.content)) return true;
    }
    for (const c of n.childNodes) if (visit(c)) return true;
    return false;
  };
  return visit(root);
}

/** Is `document` a WAM document? */
export function isWamDocument(document) {
  if (getPagePolicy(document).hasHeader) return true;
  if (findPolicyLinks(document).length > 0) return true;
  if (hasAnyWamAttribute(document)) return true;
  const container = containerElementOf(document);
  return !!container && isWamDocument(container.ownerDocument);
}
