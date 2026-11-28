import { JSDOM } from 'jsdom';
import {
  indexTemplates, parseWamPolicyHeader, parsePolicyFile, combineSources, setPagePolicy,
} from '../src/index.js';

export const URL_BASE = 'https://example.com/page';

/**
 * Build a document with page-level policy.
 * @param {string} html body markup (wrapped in html/body by the parser)
 * @param {{header?: string, files?: (string|null)[], url?: string, head?: string}} [opts]
 */
export function load(html, { header, files = [], url = URL_BASE, head = '' } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head>${head}</head><body>${html}</body></html>`, { url });
  const doc = dom.window.document;
  applyPolicy(doc, { header, files, url });
  return doc;
}

export function applyPolicy(doc, { header, files = [], url = URL_BASE } = {}) {
  indexTemplates(doc);
  const sources = [];
  if (header !== undefined) sources.push(parseWamPolicyHeader(header, url));
  for (const f of files) sources.push(parsePolicyFile(f, { document: doc }));
  setPagePolicy(doc, combineSources(sources, { hasHeader: header !== undefined }));
  return doc;
}

/** Put markup in the real iframe `#id` of `doc`; returns the frame's Document. */
export function fillFrame(doc, id, html, opts = {}) {
  const frame = doc.getElementById(id);
  const inner = frame.contentDocument;
  inner.body.innerHTML = html;
  applyPolicy(inner, opts);
  return inner;
}

export const $ = (doc, id) => doc.getElementById(id);
export const grants = (policyOrSet) => [...(policyOrSet.grants ?? policyOrSet)].sort();
