// Section "Terminology": WAM document.
import { ATTRIBUTES, splitAsciiWhitespace, asciiLower } from './util.js';
import { isElement, containerElementOf } from './dom.js';
import { getPagePolicy } from './combine.js';

/** <link> elements whose rel includes `wam-policy`. Light tree only (see README). */
export function findPolicyLinks(document) {
  return [...document.getElementsByTagName('link')].filter((l) =>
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
