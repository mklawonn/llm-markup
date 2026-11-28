import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isWamDocument, findPolicyLinks, setContainerElement } from '../src/index.js';
import { load, $, fillFrame } from '../support/helpers.js';

describe('WAM document detection', () => {
  test('plain document is not a WAM document', () => {
    assert.equal(isWamDocument(load('<p>x</p>')), false);
  });
  test('WAM-Policy header field, even an unparseable or empty one', () => {
    assert.equal(isWamDocument(load('<p>x</p>', { header: 'input=all' })), true);
    assert.equal(isWamDocument(load('<p>x</p>', { header: '(((' })), true);
    assert.equal(isWamDocument(load('<p>x</p>', { header: '' })), true);
  });
  test('link whose rel includes wam-policy (token list, case-insensitive)', () => {
    const h = (rel) => load('', { head: `<link rel="${rel}" href="/p.json">` });
    assert.equal(isWamDocument(h('wam-policy')), true);
    assert.equal(isWamDocument(h('preload WAM-Policy')), true);
    assert.equal(isWamDocument(h('wam-policy-x')), false);
    assert.equal(isWamDocument(h('stylesheet')), false);
    assert.equal(findPolicyLinks(load('', { head: '<link rel="wam-policy" href="/a"><link rel="wam-policy" href="/b">' })).length, 2);
  });
  test('a link that is not a child of head has no effect', () => {
    assert.equal(isWamDocument(load('<link rel="wam-policy" href="/p.json">')), false);
    assert.equal(isWamDocument(load('<div><link rel="wam-policy" href="/p.json"></div>')), false);
    assert.equal(isWamDocument(load('', { head: '<noscript><link rel="wam-policy" href="/p.json"></noscript>' })), false);
  });
  test('each defined attribute makes it a WAM document', () => {
    for (const a of ['wam-policy-input', 'wam-policy-output', 'wam-policy-memory', 'wam-policy-requires', 'wam-intent-importance',
      'wam-intent-category', 'wam-intent-description', 'wam-provenance-source', 'wam-provenance-citation', 'wam-provenance-operation']) {
      assert.equal(isWamDocument(load(`<div><p ${a}="">x</p></div>`)), true, a);
    }
  });
  test('attributes that are not defined do not count', () => {
    assert.equal(isWamDocument(load('<p wam-policy-foo="x" wam-intent="y" data-wam-policy-input="z">x</p>')), false);
  });
  test('attribute inside a shadow tree', () => {
    const d = load('<div id="h"></div>');
    $(d, 'h').attachShadow({ mode: 'open' }).innerHTML = '<p wam-policy-output="exact">x</p>';
    assert.equal(isWamDocument(d), true);
  });
  test('attribute inside template contents counts', () => {
    assert.equal(isWamDocument(load('<template><p wam-policy-output="exact">x</p></template>')), true);
  });
  test('link inside a shadow tree is not a policy link', () => {
    const d = load('<div id="h"></div>');
    $(d, 'h').attachShadow({ mode: 'open' }).innerHTML = '<link rel="wam-policy" href="/p">';
    assert.equal(isWamDocument(d), false);
  });
  test('framed document is a WAM document when its container is in a WAM document', () => {
    const d = load('<iframe id="f"></iframe><p wam-policy-output="exact">x</p>');
    const inner = fillFrame(d, 'f', '<p>plain</p>');
    assert.equal(isWamDocument(inner), true);
  });
  test('framed document is not a WAM document when its container is not', () => {
    const d = load('<iframe id="f"></iframe>');
    const inner = fillFrame(d, 'f', '<p>plain</p>');
    assert.equal(isWamDocument(inner), false);
  });
  test('a WAM document inside a plain embedding document is still a WAM document', () => {
    const d = load('<iframe id="f"></iframe>');
    const inner = fillFrame(d, 'f', '<p wam-policy-input="all">x</p>');
    assert.equal(isWamDocument(inner), true);
    assert.equal(isWamDocument(d), false);
  });
  test('explicit container', () => {
    const outer = load('<iframe id="f"></iframe><p wam-policy-output="exact">x</p>');
    const other = load('<p>x</p>');
    assert.equal(isWamDocument(other), false);
    setContainerElement(other, $(outer, 'f'));
    assert.equal(isWamDocument(other), true);
  });
});
