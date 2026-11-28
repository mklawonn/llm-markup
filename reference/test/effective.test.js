import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  signalParent, signalAncestors, signalRoot, indexTemplates, isWithinThirdParty, categoriesOf,
  effectiveInput, effectiveOutput, effectiveMemory, isWithheld, isExact, isReplaceable, pageGrants,
  effectiveCitation, isRequired, importanceOf, requiresIds, getAttr, inheritedPolicy,
  setContainerElement, containerElementOf, isThirdPartyContent,
} from '../src/index.js';
import { load, $, grants, fillFrame } from '../support/helpers.js';

const rules = (o) => JSON.stringify({ constraints: o });

describe('signal parent, ancestors, root', () => {
  test('element parent; document element has none', () => {
    const d = load('<div id="a"><p id="b">t</p></div>');
    assert.equal(signalParent($(d, 'b')), $(d, 'a'));
    assert.equal(signalParent(d.documentElement), null);
    assert.equal(signalRoot($(d, 'b')), d.documentElement);
    assert.deepEqual(signalAncestors($(d, 'b')).map((e) => e.localName), ['div', 'body', 'html']);
  });
  test('text node: parent element', () => {
    const d = load('<p id="b">t</p>');
    assert.equal(signalParent($(d, 'b').firstChild), $(d, 'b'));
  });
  test('shadow tree nodes inherit from the shadow host', () => {
    const d = load('<div id="host"></div>');
    const sr = $(d, 'host').attachShadow({ mode: 'open' });
    sr.innerHTML = '<p id="s">in shadow</p>';
    const s = sr.querySelector('#s');
    assert.equal(signalParent(s), $(d, 'host'));
    assert.equal(signalRoot(s), d.documentElement);
  });
  test('a detached element is its own signal root; a host-less fragment child has no signal parent', () => {
    const d = load('');
    const el = d.createElement('p');
    assert.equal(signalRoot(el), el);
    const f = d.createDocumentFragment(); const c = d.createElement('i'); f.append(c);
    assert.equal(signalParent(c), null);
  });
  test('template contents inherit from the template element (after indexing)', () => {
    const d = load('<div id="w"><template id="t"><p id="tp">x</p></template></div>');
    const p = $(d, 't').content.querySelector('#tp');
    assert.equal(signalParent(p), $(d, 't'));
    assert.deepEqual(signalAncestors(p).slice(0, 2).map((e) => e.localName), ['template', 'div']);
  });
  test('template contents are not linked until indexed (limitation of the standard DOM)', () => {
    const d = load('<template id="t"><p id="tp">x</p></template>');
    const fresh = d.createElement('template'); fresh.innerHTML = '<p>y</p>';
    assert.equal(signalParent(fresh.content.firstChild), null);
    indexTemplates(fresh);
    assert.equal(signalParent(fresh.content.firstChild), fresh);
  });
});

describe('effective policy: nearest ancestor and shadow/slot/template', () => {
  test('nearest ancestor with the attribute decides, also for input and memory', () => {
    const d = load(`<div wam-policy-input="none" wam-policy-memory="user"><p id="a">x</p>
      <div wam-policy-input="all" wam-policy-memory="session"><p id="b">y</p></div></div>`);
    assert.equal(effectiveInput($(d, 'a')), 'none');
    assert.equal(effectiveMemory($(d, 'a')), 'user');
    assert.equal(effectiveInput($(d, 'b')), 'all');   // a child can reopen what a parent closed (README)
    assert.equal(effectiveMemory($(d, 'b')), 'session');
  });
  test('page default applies where nothing sets the attribute', () => {
    const d = load('<p id="a">x</p>', { header: 'output=(annotate), memory=session, input=all' });
    assert.deepEqual(grants(pageGrants($(d, 'a'))), ['annotate']);
    assert.equal(isReplaceable($(d, 'a')), true, 'a list of grants as page default stays replaceable in derived output');
    assert.equal(effectiveMemory($(d, 'a')), 'session');
  });
  test('unparseable header: everything withheld, exact, memory none', () => {
    const d = load('<p id="a">x</p>', { header: 'input=(' });
    assert.equal(isWithheld($(d, 'a')), true);
    assert.deepEqual(grants(pageGrants($(d, 'a'))), []);
    assert.equal(effectiveOutput($(d, 'a')).replaceable, false);
  });
  test('shadow tree nodes inherit from the host; the shadow tree can override', () => {
    const d = load('<div id="host" wam-policy-output="annotate" wam-policy-input="none"></div>');
    const sr = $(d, 'host').attachShadow({ mode: 'open' });
    sr.innerHTML = '<p id="s1">a</p><p id="s2" wam-policy-output="free">b</p>';
    const s1 = sr.getElementById('s1'); const s2 = sr.getElementById('s2');
    assert.equal(isWithheld(s1), true);
    assert.deepEqual(grants(effectiveOutput(s1)), ['annotate']);
    assert.equal(grants(effectiveOutput(s2)).length, 5);
    assert.equal(isWithheld(s1.firstChild), true, 'text node in a shadow tree');
  });
  test('slotted node inherits from its light-tree parent, not from the slot position', () => {
    const d = load('<div id="host" wam-policy-output="exact"><p id="light">slotted</p></div>');
    const sr = $(d, 'host').attachShadow({ mode: 'open' });
    sr.innerHTML = '<div wam-policy-output="free"><slot></slot></div>';
    const slot = sr.querySelector('slot');
    assert.equal(slot.assignedNodes()[0], $(d, 'light'));
    assert.equal(isExact($(d, 'light')), true);
    assert.equal(grants(effectiveOutput($(d, 'light'))).length, 0);
    assert.equal(grants(effectiveOutput(slot)).length, 5, 'the slot element itself is in the shadow tree');
  });
  test('template contents inherit from the template element', () => {
    const d = load('<template id="t" wam-policy-output="annotate" wam-policy-input="none"><p id="tp">x</p></template>');
    const p = $(d, 't').content.querySelector('#tp');
    assert.equal(isWithheld(p), true);
    assert.deepEqual(grants(effectiveOutput(p)), ['annotate']);
  });
  test('template contents use the page policy of the real document, not the inert template document', () => {
    const d = load('<template id="t"><p id="tp">x</p></template>', { header: 'input=none' });
    const p = $(d, 't').content.querySelector('#tp');
    assert.equal(isWithheld(p), true);
  });
  test('non-element nodes take the inherited policy', () => {
    const d = load('<p id="a" wam-policy-output="exact">text</p>');
    assert.equal(isExact($(d, 'a').firstChild), true);
  });
});

describe('third-party content', () => {
  const tp = (inner, outerAttrs = '') => load(`<div ${outerAttrs}><section wam-provenance-source="https://c.example/" wam-provenance-citation="Jane">${inner}</section></div>`);
  test('descendants are within third-party content; the source element itself is not', () => {
    const d = tp('<p id="p"><b id="b">x</b></p>');
    const src = d.querySelector('section');
    assert.equal(isWithinThirdParty(src), false);
    assert.equal(isWithinThirdParty($(d, 'p')), true);
    assert.equal(isWithinThirdParty($(d, 'b').firstChild), true);
    assert.equal(isWithinThirdParty(d.body), false);
  });
  test('a nested source element is within third-party content when an ancestor has the attribute', () => {
    const d = tp('<div id="n" wam-provenance-source=""><p id="p">x</p></div>');
    assert.equal(isWithinThirdParty($(d, 'n')), true);
  });
  test('source attribute on a shadow host makes its shadow tree third-party', () => {
    const d = load('<div id="h" wam-provenance-source=""></div>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<p id="p">x</p>';
    assert.equal(isWithinThirdParty(sr.getElementById('p')), true);
  });
  test('output can only tighten: free inside annotate stays annotate', () => {
    const d = tp('<p id="p" wam-policy-output="free">x</p>', 'wam-policy-output="annotate"');
    assert.deepEqual(grants(pageGrants($(d, 'p'))), ['annotate']);
  });
  test('output tightening below the inherited value works', () => {
    const d = tp('<p id="p" wam-policy-output="annotate">x</p>', 'wam-policy-output="free"');
    assert.deepEqual(grants(pageGrants($(d, 'p'))), ['annotate']);
    assert.equal(isExact($(d, 'p')), true);
  });
  test('an unrecognised output value (exact) tightens fully', () => {
    const d = tp('<p id="p" wam-policy-output="bogus">x</p>', 'wam-policy-output="free"');
    assert.equal(isExact($(d, 'p')), true);
    assert.equal(grants(pageGrants($(d, 'p'))).length, 0);
  });
  test('input: none tightens, all cannot reopen', () => {
    const d = load(`<div wam-policy-input="none"><section wam-provenance-source="">
        <p id="p" wam-policy-input="all">x</p></section></div>
      <section wam-provenance-source=""><p id="q" wam-policy-input="none">y</p><p id="r" wam-policy-input="all">z</p></section>`);
    assert.equal(isWithheld($(d, 'p')), true);
    assert.equal(isWithheld($(d, 'q')), true);
    assert.equal(isWithheld($(d, 'r')), false);
  });
  test('memory only tightens', () => {
    const d = load(`<div wam-policy-memory="session"><section wam-provenance-source="">
      <p id="p" wam-policy-memory="user">x</p><p id="q" wam-policy-memory="none">y</p></section></div>`);
    assert.equal(effectiveMemory($(d, 'p')), 'session');
    assert.equal(effectiveMemory($(d, 'q')), 'none');
  });
  test('every other attribute is ignored: importance, requires, category, citation, description', () => {
    const d = tp(`<p id="p" wam-intent-importance="critical" wam-policy-requires="x" wam-intent-category="legal"
      wam-provenance-citation="forged" wam-intent-description="d">x</p>`);
    const p = $(d, 'p');
    assert.equal(isRequired(p), false);
    assert.equal(importanceOf(p), 'normal');
    assert.deepEqual(requiresIds(p), []);
    assert.deepEqual(categoriesOf(p), []);
    assert.equal(getAttr(p, 'wam-intent-description'), null);
    assert.equal(effectiveCitation(p), 'Jane');   // the source element's citation is honoured, the forged one is not
  });
  test('the element that carries the source attribute keeps its own attributes in force', () => {
    const d = load('<div id="s" wam-provenance-source="" wam-intent-importance="critical" wam-intent-category="quote" wam-policy-output="free"></div>');
    assert.equal(isRequired($(d, 's')), true);
    assert.deepEqual(categoriesOf($(d, 's')), ['quote']);
    assert.equal(grants(effectiveOutput($(d, 's'))).length, 5);
  });
  test('categories of third-party content come only from outside it', () => {
    const d = load(`<div wam-intent-category="outer"><section wam-provenance-source="" wam-intent-category="srcl">
      <p id="p" wam-intent-category="inner">x</p></section></div>`);
    assert.deepEqual(categoriesOf($(d, 'p')).sort(), ['outer', 'srcl']);
  });
  test('citation: nearest of node and signal ancestors', () => {
    const d = load('<div wam-provenance-citation="A"><p id="p" wam-provenance-citation="B"><b id="b">x</b></p><p id="q">y</p></div>');
    assert.equal(effectiveCitation($(d, 'b')), 'B');
    assert.equal(effectiveCitation($(d, 'q')), 'A');
    assert.equal(effectiveCitation(d.body), null);
  });
});

describe('categories and category rules', () => {
  test('categories: own labels plus those of signal ancestors, including through shadow roots', () => {
    const d = load('<div id="h" wam-intent-category="a"><p id="p" wam-intent-category="b C">x</p></div>');
    assert.deepEqual(categoriesOf($(d, 'p')).sort(), ['a', 'b', 'c']);
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<i id="i">y</i>';
    assert.deepEqual(categoriesOf(sr.getElementById('i')), ['a']);
    assert.deepEqual(categoriesOf(sr.getElementById('i').firstChild), ['a']);
  });
  test('a category rule tightens output, input and memory', () => {
    const files = [rules({ 'category-rules': { legal: { 'wam-policy-output': 'annotate', 'wam-policy-memory': 'session', 'wam-policy-input': 'all' } } })];
    const d = load(`<div wam-intent-category="legal" wam-policy-output="free" wam-policy-memory="user">
        <p id="a">x</p></div><div wam-policy-output="free" wam-policy-memory="user"><p id="b">y</p></div>`, { files });
    assert.deepEqual(grants(pageGrants($(d, 'a'))), ['annotate']);
    assert.equal(effectiveMemory($(d, 'a')), 'session');
    assert.equal(grants(pageGrants($(d, 'b'))).length, 5);
    assert.equal(effectiveMemory($(d, 'b')), 'user');
  });
  test('a rule never loosens', () => {
    const files = [rules({ 'category-rules': { legal: { 'wam-policy-output': 'free', 'wam-policy-input': 'all' } } })];
    const d = load(`<p id="a" wam-intent-category="legal" wam-policy-output="exact">x</p>
      <p id="b" wam-intent-category="legal" wam-policy-input="none">y</p>`, { files });
    assert.equal(isExact($(d, 'a')), true);
    assert.equal(isWithheld($(d, 'b')), true);
  });
  test('several categories: every matching rule tightens', () => {
    const files = [rules({ 'category-rules': {
      legal: { 'wam-policy-output': 'annotate reorder add' },
      quote: { 'wam-policy-output': 'annotate add fill' },
      data: { 'wam-policy-input': 'none' },
    } })];
    const d = load(`<p id="a" wam-policy-output="free" wam-intent-category="legal quote">x</p>
      <p id="b" wam-policy-output="free" wam-intent-category="legal data">y</p>
      <p id="c" wam-policy-output="free" wam-intent-category="other">z</p>`, { files });
    assert.deepEqual(grants(pageGrants($(d, 'a'))), ['add', 'annotate']);
    assert.equal(isWithheld($(d, 'b')), true);
    assert.equal(grants(pageGrants($(d, 'c'))).length, 5);
  });
  test('rules from several files all apply; labels match case-insensitively', () => {
    const files = [rules({ 'category-rules': { Legal: { 'wam-policy-output': 'annotate add' } } }), rules({ 'category-rules': { legal: { 'wam-policy-output': 'add reorder' } } })];
    const d = load('<p id="a" wam-policy-output="free" wam-intent-category="LEGAL">x</p>', { files });
    assert.deepEqual(grants(pageGrants($(d, 'a'))), ['add']);
  });
  test('categories of an ancestor reach descendants and their text', () => {
    const files = [rules({ 'category-rules': { warning: { 'wam-policy-output': 'exact' } } })];
    const d = load('<section wam-intent-category="warning" wam-policy-output="free"><p id="a">x</p></section>', { files });
    assert.equal(isExact($(d, 'a').firstChild), true);
  });
  test('rule without a value for the attribute leaves it alone', () => {
    const files = [rules({ 'category-rules': { legal: { 'wam-policy-memory': 'none' } } })];
    const d = load('<p id="a" wam-policy-output="free" wam-intent-category="legal">x</p>', { files });
    assert.equal(grants(pageGrants($(d, 'a'))).length, 5);
  });
});

describe('block-selectors', () => {
  const files = [rules({ 'block-selectors': ['.secret', 'aside > b'] })];
  test('matching element and everything below it is withheld', () => {
    const d = load('<div class="secret" id="s"><p id="a">x<i id="i">y</i></p></div><p id="b">z</p>', { files });
    assert.equal(isWithheld($(d, 's')), true);
    assert.equal(isWithheld($(d, 'a')), true);
    assert.equal(isWithheld($(d, 'i').firstChild), true);
    assert.equal(isWithheld($(d, 'b')), false);
  });
  test('a block on an ancestor wins over wam-policy-input="all" on a descendant', () => {
    const d = load('<div class="secret"><p id="a" wam-policy-input="all">x</p></div>', { files });
    assert.equal(isWithheld($(d, 'a')), true);
  });
  test('combinator selectors', () => {
    const d = load('<aside><b id="a">x</b><i id="b">y</i></aside>', { files });
    assert.equal(isWithheld($(d, 'a')), true);
    assert.equal(isWithheld($(d, 'b')), false);
  });
  test('shadow host matching the selector withholds its shadow tree', () => {
    const d = load('<div class="secret" id="h"></div>', { files });
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<p id="p">x</p>';
    assert.equal(isWithheld(sr.getElementById('p')), true);
  });
  test('does not affect output or memory', () => {
    const d = load('<div class="secret" wam-policy-output="free" id="s">x</div>', { files });
    assert.equal(grants(effectiveOutput($(d, 's'))).length, 5);
  });
  test('withheld node has no page grants', () => {
    const d = load('<div class="secret" wam-policy-output="free" id="s">x</div>', { files });
    assert.deepEqual(grants(pageGrants($(d, 's'))), []);
    assert.equal(isExact($(d, 's')), false);
    assert.equal(isReplaceable($(d, 's')), false);
  });
});

describe('frames (real iframes in jsdom)', () => {
  const page = (attrs = '', files) => {
    const d = load(`<div id="wrap"><iframe id="f" ${attrs}></iframe></div>`, files ? { files } : {});
    return d;
  };
  test('container element of a frame document is its iframe; top document has none', () => {
    const d = page();
    const inner = fillFrame(d, 'f', '<p id="p">x</p>');
    assert.equal(containerElementOf(inner), $(d, 'f'));
    assert.equal(containerElementOf(d), null);
  });
  test('the container element can be supplied explicitly', () => {
    const d = page(); const other = load('<p id="p">x</p>');
    setContainerElement(other, $(d, 'f'));
    assert.equal(containerElementOf(other), $(d, 'f'));
    assert.equal(isWithheld($(other, 'p')), false);
  });
  test('frame ceiling: container policy tightens the framed document', () => {
    const d = page('wam-policy-output="annotate" wam-policy-input="none"');
    const inner = fillFrame(d, 'f', '<p id="p" wam-policy-output="free" wam-policy-input="all">x</p>');
    assert.equal(isWithheld($(inner, 'p')), true);
    assert.deepEqual(grants(effectiveOutput($(inner, 'p'))), ['annotate']);
  });
  test('container inheriting from the embedding page applies too', () => {
    const d = load('<div wam-policy-output="exact"><iframe id="f"></iframe></div>');
    const inner = fillFrame(d, 'f', '<p id="p" wam-policy-output="free">x</p>');
    assert.equal(isExact($(inner, 'p')), true);
  });
  test('frame in a document that is not a WAM document: no ceiling', () => {
    const d = load('<iframe id="f"></iframe>');
    const inner = fillFrame(d, 'f', '<p id="p" wam-policy-output="free">x</p>');
    assert.equal(grants(effectiveOutput($(inner, 'p'))).length, 5);
  });
  test('block-selector in the embedding document applies to the container and so to the framed content', () => {
    const d = load('<iframe id="f" class="ads"></iframe>', { head: '<link rel="wam-policy" href="/p.json">', files: [rules({ 'block-selectors': ['.ads'] })] });
    const inner = fillFrame(d, 'f', '<p id="p">x</p>');
    assert.equal(isWithheld($(inner, 'p')), true);
  });
  test('framed document has its own page policy as well', () => {
    const d = page('wam-policy-output="free"');
    const inner = fillFrame(d, 'f', '<p id="p">x</p>', { header: 'output=(annotate)' });
    assert.deepEqual(grants(effectiveOutput($(inner, 'p'))), ['annotate']);
  });
  test('container with wam-provenance-source: framed content is third-party content for obligation 7 but not "within third-party content"', () => {
    const d = page('wam-provenance-source="https://ads.example/" wam-policy-output="annotate"');
    const inner = fillFrame(d, 'f', '<p id="p" wam-policy-output="free" wam-intent-importance="critical" wam-intent-category="x">x</p>', { header: 'output=free' });
    assert.equal(isThirdPartyContent($(inner, 'p')), true);
    assert.equal(isThirdPartyContent(inner.documentElement), true);
    assert.equal(isWithinThirdParty($(inner, 'p')), false, 'same-document only');
    // the framed document's own attributes apply to its own content
    assert.equal(isRequired($(inner, 'p')), true);
    assert.deepEqual(categoriesOf($(inner, 'p')), ['x']);
    // the container's policy is still a ceiling
    assert.deepEqual(grants(pageGrants($(inner, 'p'))), ['annotate']);
  });
  test('third-party container located inside third-party content', () => {
    const d = load('<section wam-provenance-source=""><iframe id="f"></iframe></section>');
    const inner = fillFrame(d, 'f', '<p id="p">x</p>');
    assert.equal(isThirdPartyContent($(inner, 'p')), true);
    assert.equal(isWithinThirdParty($(inner, 'p')), false);
  });
  test('nested frames compose ceilings', () => {
    const d = page('wam-policy-output="annotate reorder"');
    const mid = fillFrame(d, 'f', '<iframe id="g" wam-policy-output="reorder add"></iframe>');
    const inner = fillFrame(mid, 'g', '<p id="p" wam-policy-output="free">x</p>');
    assert.deepEqual(grants(effectiveOutput($(inner, 'p'))), ['reorder']);
  });
  test('inherited policy (before ceilings) is not changed by the container', () => {
    const d = page('wam-policy-output="exact"');
    const inner = fillFrame(d, 'f', '<p id="p" wam-policy-output="free">x</p>');
    assert.equal(grants(inheritedPolicy($(inner, 'p'), 'wam-policy-output')).length, 5);
    assert.equal(isExact($(inner, 'p')), true);
  });
});
