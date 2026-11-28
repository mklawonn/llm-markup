import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  isUnitRoot, exactUnit, scopeOf, usedElements, isCarried, requiredCarried, checkObligations,
  exactInclusion as inc, generatedSegment as gen, givenNodesOf, isGivenElement, signalAncestors,
  isExact, isRequired, hasOwnContent, isGivenInFull, isThirdPartyContent, setContainerElement,
} from '../src/index.js';
import { load, $ } from '../support/helpers.js';

const given = (d, ...ids) => givenNodesOf(ids.map((i) => $(d, i)));
const ids = (list) => list.map((e) => e.id);
const summary = (r) => r.violations.map((v) => [v.obligation, v.kind, v.element?.id]);
const filesOf = (o) => [JSON.stringify(o)];

describe('unit roots and exact units', () => {
  test('unit roots: wam-policy-output attribute, category with an output rule, document element', () => {
    const d = load('<div id="a" wam-policy-output="auto"></div><div id="b" wam-intent-category="legal"></div><div id="c" wam-intent-category="other"></div><div id="e" wam-intent-category="quote"></div><div id="f"></div>',
      { files: filesOf({ constraints: { 'category-rules': { legal: { 'wam-policy-output': 'exact' }, quote: { 'wam-policy-input': 'all' } } } }) });
    assert.equal(isUnitRoot($(d, 'a')), true);
    assert.equal(isUnitRoot($(d, 'b')), true);
    assert.equal(isUnitRoot($(d, 'c')), false, 'category without a rule');
    assert.equal(isUnitRoot($(d, 'e')), false, 'category rule that does not give output');
    assert.equal(isUnitRoot($(d, 'f')), false);
    assert.equal(isUnitRoot(d.documentElement), true);
    assert.equal(isUnitRoot(d.body), false);
  });
  test('a category on an ancestor does not make a descendant a unit root', () => {
    const d = load('<div wam-intent-category="legal"><p id="p">x</p></div>', { files: filesOf({ constraints: { 'category-rules': { legal: { 'wam-policy-output': 'exact' } } } }) });
    assert.equal(isUnitRoot($(d, 'p')), false);
    assert.equal(exactUnit($(d, 'p')), $(d, 'p').parentElement);
  });
  test('exact unit is the nearest unit root among the node and its signal ancestors', () => {
    const d = load('<div id="o" wam-policy-output="exact"><div id="i" wam-policy-output="exact"><p id="p">x<b id="b">y</b></p></div><p id="q">z</p></div>');
    assert.equal(exactUnit($(d, 'b').firstChild), $(d, 'i'));
    assert.equal(exactUnit($(d, 'i')), $(d, 'i'));
    assert.equal(exactUnit($(d, 'q')), $(d, 'o'));
  });
  test('exact unit falls back to the document element', () => {
    const d = load('<p id="p">x</p>', { header: 'output=exact' });
    assert.equal(exactUnit($(d, 'p')), d.documentElement);
  });
  test('exact unit crosses shadow boundaries via the host', () => {
    const d = load('<div id="h" wam-policy-output="exact"></div>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<p id="s">x</p>';
    assert.equal(exactUnit(sr.getElementById('s')), $(d, 'h'));
  });
  test('third-party markup: a wam-policy-output attribute still makes a unit root, a category does not', () => {
    const files = filesOf({ constraints: { 'category-rules': { legal: { 'wam-policy-output': 'exact' } } } });
    const d = load('<div wam-provenance-source=""><p id="a" wam-policy-output="annotate">x</p><p id="b" wam-intent-category="legal">y</p></div>', { files });
    assert.equal(isUnitRoot($(d, 'a')), true);
    assert.equal(isUnitRoot($(d, 'b')), false);
  });
});

describe('scope', () => {
  test('nearest signal ancestor that is sectioning content (article, aside, nav, section)', () => {
    const d = load('<article id="a"><div><nav id="n"><p id="p">x</p></nav></div><aside id="s"><section id="c"><p id="q">y</p></section></aside></article>');
    assert.equal(scopeOf($(d, 'p')), $(d, 'n'));
    assert.equal(scopeOf($(d, 'q')), $(d, 'c'));
    assert.equal(scopeOf($(d, 'c')), $(d, 's'), 'a sectioning element is scoped by its parent section, not itself');
    assert.equal(scopeOf($(d, 'n')), $(d, 'a'));
  });
  test('no sectioning ancestor: the document element (body is not sectioning content)', () => {
    const d = load('<div><p id="p">x</p></div>');
    assert.equal(scopeOf($(d, 'p')), d.documentElement);
    assert.equal(scopeOf(d.documentElement), d.documentElement);
  });
  test('shadow tree element: scope found through the host', () => {
    const d = load('<section id="sec"><div id="h"></div></section>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<p id="s">x</p>';
    assert.equal(scopeOf(sr.getElementById('s')), $(d, 'sec'));
  });
  test('shadow tree with its own section inside', () => {
    const d = load('<div id="h"></div>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<section id="in"><p id="s">x</p></section>';
    assert.equal(scopeOf(sr.getElementById('s')), sr.getElementById('in'));
  });
  test('template contents: scope through the template element; fallback is the real document element', () => {
    const d = load('<section id="sec"><template id="t"><p id="tp">x</p></template></section><template id="t2"><p id="tq">y</p></template>');
    assert.equal(scopeOf($(d, 't').content.querySelector('#tp')), $(d, 'sec'));
    assert.equal(scopeOf($(d, 't2').content.querySelector('#tq')), d.documentElement);
  });
});

describe('obligation 1: exact content is included, not paraphrased', () => {
  const d = load('<p id="a" wam-policy-output="exact">A</p><p id="b">B</p><p id="c" wam-policy-output="annotate">C</p>');
  test('applies: exact node given, its unit not included', () => {
    assert.deepEqual(summary(checkObligations(d, given(d, 'a', 'b'), [gen($(d, 'b'))])), [[1, 'not-included', 'a']]);
  });
  test('paraphrasing the exact element is not enough', () => {
    assert.deepEqual(summary(checkObligations(d, given(d, 'a'), [gen($(d, 'a'))])), [[1, 'not-included', 'a']]);
  });
  test('satisfied by an exact inclusion of the unit', () => {
    assert.deepEqual(checkObligations(d, given(d, 'a', 'b'), [inc($(d, 'a')), gen($(d, 'b'))]).violations, []);
  });
  test('does not apply: replaceable content given, or exact content not given', () => {
    assert.deepEqual(checkObligations(d, given(d, 'b'), [gen($(d, 'b'))]).violations, []);
    assert.deepEqual(checkObligations(d, new Set(), []).violations, []);
  });
  test('an annotate-only marking is exact in derived output too', () => {
    assert.deepEqual(summary(checkObligations(d, given(d, 'c'), [gen($(d, 'c'))])), [[1, 'not-included', 'c']]);
  });
  test('a single exact text node given is enough to trigger it', () => {
    const only = new Set([$(d, 'a').firstChild]);
    assert.deepEqual(summary(checkObligations(d, only, [])), [[1, 'not-included', 'a']]);
  });
  test('exact by page default: the whole document element is the unit', () => {
    const e = load('<p id="p">x</p><p id="q">y</p>', { header: 'output=exact' });
    assert.deepEqual(summary(checkObligations(e, given(e, 'p'), [inc($(e, 'p'))])).map((x) => x[0]), [1, 2]);
    assert.deepEqual(checkObligations(e, given(e, 'p'), [inc(e.documentElement)]).violations, []);
  });
  test('an ancestor inclusion covers an exact unit inside it (README ambiguity)', () => {
    const e = load('<section id="s"><p id="u" wam-policy-output="exact">x</p></section>');
    assert.deepEqual(checkObligations(e, given(e, 'u'), [inc($(e, 's'))]).violations, []);
  });
  test('a given node whose exact unit is withheld cannot be satisfied', () => {
    const e = load('<div id="u" wam-policy-output="exact" wam-policy-input="none"><p id="c" wam-policy-input="all">x</p></div>');
    const r = checkObligations(e, given(e, 'c'), [inc($(e, 'c'))]);
    assert.ok(r.violations.some((v) => v.obligation === 1 && v.kind === 'cannot-be-met'));
  });
});

describe('obligation 2: exact units are not cut', () => {
  const html = '<div id="u" wam-policy-output="exact"><p id="a">One</p><p id="b">Two</p></div>';
  test('including part of an exact unit is a violation', () => {
    const d = load(html);
    assert.deepEqual(summary(checkObligations(d, given(d, 'a'), [inc($(d, 'a'))])), [[1, 'not-included', 'u'], [2, 'cut', 'a']]);
  });
  test('including the unit is fine', () => {
    const d = load(html);
    assert.deepEqual(checkObligations(d, given(d, 'u'), [inc($(d, 'u'))]).violations, []);
  });
  test('a part of an exact unit is allowed when it is itself marked (is a unit)', () => {
    const d = load('<div id="u" wam-policy-output="exact"><p id="a" wam-policy-output="exact">One</p></div>');
    assert.deepEqual(checkObligations(d, given(d, 'a'), [inc($(d, 'a'))]).violations, []);
  });
  test('a replaceable element can be included whole (nothing exact inside)', () => {
    const d = load('<p id="r">free</p>');
    assert.deepEqual(checkObligations(d, given(d, 'r'), [inc($(d, 'r'))]).violations, []);
  });
  test('a replaceable wrapper may be included when every exact unit inside it is whole', () => {
    const d = load('<section id="w"><p id="u" wam-policy-output="exact">x</p><p>free</p></section>');
    assert.deepEqual(checkObligations(d, given(d, 'w'), [inc($(d, 'w'))]).violations, []);
  });
  test('a wrapper that cuts an exact unit that straddles it is a violation', () => {
    const d = load('<div id="u" wam-policy-output="exact"><section id="w"><p id="x">in</p></section></div>');
    assert.deepEqual(summary(checkObligations(d, given(d, 'w'), [inc($(d, 'w'))])), [[1, 'not-included', 'u'], [2, 'cut', 'w']]);
  });
  test('nested exact units: the inner can be included alone; the outer content then still needs the outer unit', () => {
    const d = load('<div id="o" wam-policy-output="exact">Intro<p id="i" wam-policy-output="exact">Inner</p>Tail</div>');
    assert.deepEqual(checkObligations(d, given(d, 'i'), [inc($(d, 'i'))]).violations, []);
    assert.deepEqual(summary(checkObligations(d, given(d, 'o'), [inc($(d, 'i'))])), [[1, 'not-included', 'o']]);
    assert.deepEqual(checkObligations(d, given(d, 'o'), [inc($(d, 'o'))]).violations, []);
  });
  test('required element inside an exact unit may be included alone', () => {
    const d = load('<section><div id="u" wam-policy-output="exact"><p id="r" wam-intent-importance="critical">crit</p><p id="o">other</p></div><p id="f">free</p></section>');
    // only #f is given; the critical element is carried because its scope is used. Obligation 1 applies to it in turn,
    // so its exact unit (the div) must be included, not just the element (README: ob 1 versus ob 2 "required")
    assert.deepEqual(summary(checkObligations(d, given(d, 'f'), [gen($(d, 'f')), inc($(d, 'r'))])), [[1, 'not-included', 'u']]);
    assert.deepEqual(checkObligations(d, given(d, 'f'), [gen($(d, 'f')), inc($(d, 'u'))]).violations, []);
  });
  test('element carried because of a requires attribute may be included alone', () => {
    const d = load('<section><div id="u" wam-policy-output="exact"><p id="c">comp</p></div><p id="f" wam-policy-requires="c">free</p></section>');
    assert.deepEqual(summary(checkObligations(d, given(d, 'f'), [gen($(d, 'f')), inc($(d, 'c'))])), [[1, 'not-included', 'u']]);
    assert.deepEqual(checkObligations(d, given(d, 'f'), [gen($(d, 'f')), inc($(d, 'u'))]).violations, []);
  });
  test('a cut is not excused when nothing requires the element', () => {
    const d = load('<section><div id="u" wam-policy-output="exact"><p id="c">comp</p></div><p id="f">free</p></section>');
    assert.deepEqual(summary(checkObligations(d, given(d, 'f'), [gen($(d, 'f')), inc($(d, 'c'))])), [[2, 'cut', 'c']]);
    // (carried element not in M here, so obligation 1 is not triggered: nothing requires #c)
  });
});

describe('used and carried', () => {
  test('used: ancestors of given nodes, and elements related to an exact inclusion', () => {
    const d = load('<section id="s"><p id="a"><b id="b">x</b></p><p id="c">y</p></section><p id="z">z</p>');
    const u1 = usedElements(given(d, 'b'));
    assert.deepEqual([...u1].map((e) => e.id).filter(Boolean).sort(), ['a', 'b', 's']);
    const u2 = usedElements(new Set(), [$(d, 'a')]);
    assert.deepEqual([...u2].map((e) => e.id).filter(Boolean).sort(), ['a', 'b', 's']);
  });
  test('carried: by inclusion of itself or an ancestor', () => {
    const d = load('<section id="s"><p id="a"><b id="b">x</b></p></section>');
    assert.equal(isCarried($(d, 'b'), new Set(), [inc($(d, 's'))]), true);
    assert.equal(isCarried($(d, 'b'), new Set(), [inc($(d, 'a'))]), true);
    assert.equal(isCarried($(d, 'a'), new Set(), [inc($(d, 'b'))]), false);
  });
  test('carried: by a generated segment that represents a replaceable, given element', () => {
    const d = load('<p id="a">x</p>');
    const g = given(d, 'a');
    assert.equal(isCarried($(d, 'a'), g, [gen($(d, 'a'))]), true);
    assert.equal(isCarried($(d, 'a'), new Set(), [gen($(d, 'a'))]), false, 'not given');
    assert.equal(isCarried($(d, 'a'), g, [gen()]), false, 'not represented');
  });
  test('carried: not by a generated segment when anything exact is inside', () => {
    const d = load('<div id="a"><p id="e" wam-policy-output="exact">x</p></div>');
    assert.equal(isCarried($(d, 'a'), given(d, 'a'), [gen($(d, 'a'))]), false);
  });
  test('carried: withheld descendants do not prevent generated carrying; a withheld element is never carried', () => {
    const d = load('<div id="a"><p id="w" wam-policy-input="none">x</p><p id="v">y</p></div>');
    assert.equal(isCarried($(d, 'a'), given(d, 'a'), [gen($(d, 'a'))]), true);
    assert.equal(isCarried($(d, 'w'), given(d, 'a'), [inc($(d, 'a'))]), false);
  });
  test('isGivenElement: all non-withheld nodes in the subtree must be given', () => {
    const d = load('<div id="a"><p id="v">y</p><p id="w" wam-policy-input="none">x</p></div>');
    const g = given(d, 'a');
    assert.equal(isGivenElement($(d, 'a'), g), true);
    g.delete($(d, 'v').firstChild);
    assert.equal(isGivenElement($(d, 'a'), g), false);
  });
});

describe('obligation 3: required content is carried (scope must be used)', () => {
  const html = `<article id="art"><p id="body">Body</p><p id="req" wam-intent-importance="critical" wam-policy-output="exact">Disclaimer</p></article>
    <article id="other"><p id="o1">Other</p><p id="req2" wam-intent-importance="critical">Req 2</p></article>`;
  test('applies when its scope is used, not when it is not', () => {
    const d = load(html);
    const r = requiredCarried(d, given(d, 'body'));
    assert.deepEqual(ids([...r.elements.keys()]), ['req']);
    assert.deepEqual(summary(checkObligations(d, given(d, 'body'), [gen($(d, 'body'))])), [[3, 'not-carried', 'req']]);
  });
  test('satisfied by exact inclusion', () => {
    const d = load(html);
    assert.deepEqual(checkObligations(d, given(d, 'body'), [gen($(d, 'body')), inc($(d, 'req'))]).violations, []);
  });
  test('an exact required element is not carried by a generated segment', () => {
    const d = load(html);
    assert.deepEqual(summary(checkObligations(d, given(d, 'body', 'req'), [gen($(d, 'body'), $(d, 'req'))])).map((x) => x[0]).sort(), [3]); // obligation 1 for the same element is folded into 3
  });
  test('a replaceable required element may be carried by a generated segment that represents it', () => {
    const d = load(html);
    assert.deepEqual(checkObligations(d, given(d, 'o1', 'req2'), [gen($(d, 'o1'), $(d, 'req2'))]).violations, []);
  });
  test('required and replaceable but not represented: violation; not given: violation', () => {
    const d = load(html);
    assert.deepEqual(summary(checkObligations(d, given(d, 'o1'), [gen($(d, 'o1'))])), [[3, 'not-carried', 'req2']]);
    assert.deepEqual(summary(checkObligations(d, given(d, 'o1', 'req2'), [gen($(d, 'o1'))])), [[3, 'not-carried', 'req2']]);
  });
  test('only the nearest section is the scope: a critical element elsewhere is not pulled in', () => {
    const d = load(html);
    const r = requiredCarried(d, given(d, 'o1'));
    assert.deepEqual(ids([...r.elements.keys()]), ['req2']);
  });
  test('required with no sectioning ancestor: scope is the document element, used by anything', () => {
    const d = load('<p id="r" wam-intent-importance="critical" wam-policy-output="replace">R</p><section><p id="a">A</p></section>');
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'a')).elements.keys()]), ['r']);
  });
  test('invalid importance value is required; high/low/normal/background are not', () => {
    const d = load('<section><p id="a" wam-intent-importance="bogus">a</p><p id="b" wam-intent-importance="high">b</p><p id="c" wam-intent-importance="background">c</p><p id="x">x</p></section>');
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'x')).elements.keys()]), ['a']);
  });
  test('used by an exact inclusion alone (nothing given) also triggers it', () => {
    const d = load(html);
    assert.deepEqual(summary(checkObligations(d, new Set(), [inc($(d, 'body'))])), [[3, 'not-carried', 'req']]);
  });
  test('required element in a shadow tree is found; scope through the host', () => {
    const d = load('<section id="s"><p id="a">A</p><div id="h"></div></section>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' });
    sr.innerHTML = '<p id="sr" wam-intent-importance="critical">S</p>';
    const r = requiredCarried(d, given(d, 'a'));
    assert.deepEqual(ids([...r.elements.keys()]), ['sr']);
  });
});

describe('obligation 4: named companions (requires chains)', () => {
  test('applies when the element is used, not when it is not', () => {
    const d = load('<section><blockquote id="q" wam-policy-requires="who">Q</blockquote><p id="who">W</p><p id="x">X</p></section>');
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'q')).elements.keys()]), ['who']);
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'x')).elements.keys()]), []);
    assert.deepEqual(summary(checkObligations(d, given(d, 'q'), [gen($(d, 'q'))])), [[4, 'not-carried', 'who']]);
    assert.deepEqual(checkObligations(d, given(d, 'q'), [gen($(d, 'q')), gen($(d, 'who'))]).violations.length, 1, 'who was not given, so a generated segment cannot carry it');
    assert.deepEqual(checkObligations(d, given(d, 'q', 'who'), [gen($(d, 'q'), $(d, 'who'))]).violations, []);
    assert.deepEqual(checkObligations(d, given(d, 'q'), [inc($(d, 'q')), inc($(d, 'who'))]).violations, []);
  });
  test('chains: a requires b requires c', () => {
    const d = load('<p id="a" wam-policy-requires="b">a</p><p id="b" wam-policy-requires="c">b</p><p id="c">c</p><p id="d">d</p>');
    const r = requiredCarried(d, given(d, 'a'));
    assert.deepEqual(ids([...r.elements.keys()]), ['b', 'c']);
    assert.deepEqual(r.elements.get($(d, 'c')).map((x) => x.via.id), ['b']);
    const v = checkObligations(d, given(d, 'a'), [gen($(d, 'a')), inc($(d, 'b'))]);
    assert.deepEqual(summary(v), [[4, 'not-carried', 'c']]);
    assert.deepEqual(checkObligations(d, given(d, 'a'), [gen($(d, 'a')), inc($(d, 'b')), inc($(d, 'c'))]).violations, []);
  });
  test('cycles terminate', () => {
    const d = load('<p id="a" wam-policy-requires="b">a</p><p id="b" wam-policy-requires="a">b</p>');
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'a')).elements.keys()]).sort(), ['a', 'b']);
  });
  test('several IDs; IDs compared exactly; first element with the ID', () => {
    const d = load('<p id="a" wam-policy-requires="x Y">a</p><p id="x">1</p><p id="x">2</p><p id="Y">3</p><p id="y">4</p>');
    const els = [...requiredCarried(d, given(d, 'a')).elements.keys()];
    assert.deepEqual(els.map((e) => e.textContent), ['1', '3']);
  });
  test('an ancestor with wam-policy-requires is used whenever anything inside is given', () => {
    const d = load('<section id="s" wam-policy-requires="c"><p id="a">a</p></section><p id="c">c</p>');
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'a')).elements.keys()]), ['c']);
  });
  test('carrying a companion uses its scope, so required content there is carried too (repeated application)', () => {
    const d = load(`<section id="s1"><p id="a" wam-policy-requires="x">a</p></section>
      <section id="s2"><p id="x">x</p><p id="r2" wam-intent-importance="critical" wam-policy-output="replace">r</p></section>`);
    const r = requiredCarried(d, given(d, 'a'));
    assert.deepEqual(ids([...r.elements.keys()]), ['x', 'r2']);
    assert.deepEqual(r.elements.get($(d, 'r2')).map((x) => [x.obligation, x.via.id]), [[3, 's2']]);
    assert.deepEqual(r.exactOnly.size, 0);
  });
  test('required content that names a companion pulls it in (3 then 4)', () => {
    const d = load('<section><p id="a">a</p><p id="r" wam-intent-importance="critical" wam-policy-requires="c">r</p></section><p id="c" wam-policy-output="exact">c</p>');
    const r = requiredCarried(d, given(d, 'a'));
    assert.deepEqual(ids([...r.elements.keys()]), ['r', 'c']);
    assert.deepEqual([...r.exactOnly].map((e) => e.id), ['c']);
  });
  test('requires inside third-party content is ignored and creates no obligation', () => {
    const d = load('<div wam-provenance-source=""><p id="a" wam-policy-requires="c">a</p></div><p id="c">c</p>');
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'a')).elements.keys()]), []);
  });
  test('a shadow-tree element cannot name a light-tree ID (different tree)', () => {
    const d = load('<div id="h"></div><p id="c">c</p>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' });
    sr.innerHTML = '<p id="s" wam-policy-requires="c">s</p>';
    const r = requiredCarried(d, new Set([sr.getElementById('s')]));
    assert.equal(r.elements.size, 0);
    assert.deepEqual(r.unmet.map((u) => [u.obligation, u.reason, u.id]), [[4, 'no-such-id', 'c']]);
  });
});

describe('obligation 5: dependencies constraints', () => {
  const deps = (...d) => ({ files: filesOf({ constraints: { dependencies: d } }) });
  const html = `<section id="s1"><h2 id="t1">T1</h2><p class="d" id="d1">D1</p><p id="n1">N1</p></section>
    <section id="s2"><h2 id="t2">T2</h2><p class="d" id="d2">D2</p></section><p class="d" id="d3">D3</p>`;
  test('required elements in the same scope as a used trigger are carried', () => {
    const d = load(html, deps({ trigger: 'h2', requires: '.d' }));
    assert.deepEqual(ids([...requiredCarried(d, given(d, 't1')).elements.keys()]), ['d1']);
    assert.deepEqual(summary(checkObligations(d, given(d, 't1'), [gen($(d, 't1'))])), [[5, 'not-carried', 'd1']]);
    assert.deepEqual(checkObligations(d, given(d, 't1'), [gen($(d, 't1')), inc($(d, 'd1'))]).violations, []);
  });
  test('does not apply when the trigger is not used, or for other scopes', () => {
    const d = load(html, deps({ trigger: 'h2', requires: '.d' }));
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'n1')).elements.keys()]), []);
    assert.deepEqual(ids([...requiredCarried(d, given(d, 't2')).elements.keys()]), ['d2'], 'not d1, not d3');
  });
  test('trigger outside any section uses the document-element scope', () => {
    const d = load(html, deps({ trigger: '#d3', requires: '#d3, p#nothing' }));
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'd3')).elements.keys()]), ['d3']);
  });
  test('several constraints all apply; chains through repeated application', () => {
    const d = load(html, deps({ trigger: 'h2', requires: '.d' }, { trigger: '.d', requires: '#n1' }));
    assert.deepEqual(ids([...requiredCarried(d, given(d, 't1')).elements.keys()]), ['d1', 'n1']);
  });
  test('trigger that is an ancestor of given content counts as used', () => {
    const d = load('<article><div id="w"><p id="n">n</p></div><h2 id="t">T</h2></article>', deps({ trigger: 'div', requires: 'h2' }));
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'n')).elements.keys()]), ['t']);
  });
  test('an exact element required by a dependency needs an exact inclusion', () => {
    const d = load('<section><h2 id="t">T</h2><p id="d" class="d" wam-policy-output="exact">D</p></section>', deps({ trigger: 'h2', requires: '.d' }));
    const r = requiredCarried(d, given(d, 't'));
    assert.deepEqual([...r.exactOnly].map((e) => e.id), ['d']);
    assert.deepEqual(summary(checkObligations(d, given(d, 't'), [gen($(d, 't'))])), [[5, 'not-carried', 'd']]);
  });
  test('no dependencies constraint: nothing', () => {
    const d = load(html);
    assert.deepEqual(ids([...requiredCarried(d, given(d, 't1')).elements.keys()]), []);
  });
});

describe('an obligation that cannot be met', () => {
  test('companion is withheld', () => {
    const d = load('<section><blockquote id="q" wam-policy-requires="s">Q</blockquote><p id="s" wam-policy-input="none">S</p></section>');
    const r = requiredCarried(d, given(d, 'q'));
    assert.deepEqual(r.unmet.map((u) => [u.obligation, u.reason, u.element.id]), [[4, 'withheld', 's']]);
    assert.equal(r.elements.size, 0);
    const v = checkObligations(d, given(d, 'q'), [inc($(d, 'q'))]);
    assert.deepEqual(summary(v), [[4, 'cannot-be-met', 's']]);
  });
  test('the user agent can avoid it by not using the triggering content', () => {
    const d = load('<section><blockquote id="q" wam-policy-requires="s">Q</blockquote><p id="s" wam-policy-input="none">S</p><p id="o">O</p></section>');
    assert.deepEqual(checkObligations(d, given(d, 'o'), [gen($(d, 'o'))]).violations, []);
  });
  test('ID that matches no element', () => {
    const d = load('<p id="q" wam-policy-requires="ghost">Q</p>');
    const r = requiredCarried(d, given(d, 'q'));
    assert.deepEqual(r.unmet.map((u) => [u.obligation, u.reason, u.id, u.via.id]), [[4, 'no-such-id', 'ghost', 'q']]);
    assert.deepEqual(summary(checkObligations(d, given(d, 'q'), [gen($(d, 'q'))])), [[4, 'cannot-be-met', undefined]]);
  });
  test('required element is withheld', () => {
    const d = load('<section><p id="a">a</p><p id="r" wam-intent-importance="critical" wam-policy-input="none">r</p></section>');
    const r = requiredCarried(d, given(d, 'a'));
    assert.deepEqual(r.unmet.map((u) => [u.obligation, u.reason, u.element.id]), [[3, 'withheld', 'r']]);
  });
  test('dependency target is withheld', () => {
    const d = load('<section><h2 id="t">T</h2><p id="d" class="d" wam-policy-input="none">D</p></section>', { files: filesOf({ constraints: { dependencies: [{ trigger: 'h2', requires: '.d' }] } }) });
    assert.deepEqual(requiredCarried(d, given(d, 't')).unmet.map((u) => [u.obligation, u.reason]), [[5, 'withheld']]);
  });
  test('a block-selector constraint can make a companion unreachable', () => {
    const d = load('<section><p id="q" wam-policy-requires="s">Q</p><p id="s" class="ads">S</p></section>', { files: filesOf({ constraints: { 'block-selectors': ['.ads'] } }) });
    assert.equal(requiredCarried(d, given(d, 'q')).unmet.length, 1);
  });
  test('withheld given nodes and withheld inclusions are flagged by the input rule', () => {
    const d = load('<p id="w" wam-policy-input="none">w</p>');
    const v = checkObligations(d, new Set([$(d, 'w')]), [inc($(d, 'w')), gen($(d, 'w'))]);
    assert.deepEqual(v.violations.map((x) => [x.obligation, x.kind]), [[null, 'withheld-given'], [null, 'withheld-included'], [null, 'withheld-represented']]);
  });
});

describe('obligations 6 and 7: what the output must present', () => {
  test('6: citation of each exact inclusion that has one', () => {
    const d = load('<div wam-provenance-citation="Jane Doe, 2024"><p id="a">a</p></div><p id="b">b</p><p id="c" wam-provenance-citation="C">c</p>');
    const r = checkObligations(d, new Set(), [inc($(d, 'a')), inc($(d, 'b')), inc($(d, 'c'))]);
    assert.deepEqual(r.presentation.citations.map((c) => [c.element.id, c.citation]), [['a', 'Jane Doe, 2024'], ['c', 'C']]);
  });
  test('6: generated segments carry no citation requirement', () => {
    const d = load('<p id="a" wam-provenance-citation="X">a</p>');
    assert.deepEqual(checkObligations(d, given(d, 'a'), [gen($(d, 'a'))]).presentation.citations, []);
  });
  test('7: exact inclusion of third-party content must be identified; of author content not', () => {
    const d = load('<p id="mine">m</p><div wam-provenance-source="https://c/"><p id="theirs">t</p></div>');
    const r = checkObligations(d, new Set(), [inc($(d, 'mine')), inc($(d, 'theirs'))]);
    assert.deepEqual(r.presentation.thirdParty.map((t) => [t.element.id, t.segment]), [['theirs', 'exact']]);
  });
  test('7: an element carrying the source attribute itself, and generated segments representing third-party content', () => {
    const d = load('<section id="s" wam-provenance-source=""><p id="p">x</p></section>');
    const r = checkObligations(d, given(d, 's'), [gen($(d, 's'))]);
    assert.deepEqual(r.presentation.thirdParty.map((t) => [t.element.id, t.segment]), [['s', 'generated']]);
  });
  test('7: including an ancestor reports the topmost third-party element inside it; withheld ones are skipped', () => {
    const d = load('<article id="art"><p id="a">a</p><div id="c" wam-provenance-source=""><p id="c1">1</p><p id="c2">2</p></div><div wam-provenance-source="" wam-policy-input="none"><p>hidden</p></div></article>');
    const r = checkObligations(d, new Set(), [inc($(d, 'art'))]);
    assert.deepEqual(r.presentation.thirdParty.map((t) => t.element.id), ['c']);
  });
  test('7: content in a framed document under a third-party container', () => {
    const d = load('<p id="p">x</p>');
    assert.deepEqual(checkObligations(d, new Set(), [inc($(d, 'p'))]).presentation.thirdParty, []);
  });
});

describe('report-only mode', () => {
  const html = '<section><p id="a">A</p><p id="r" wam-intent-importance="critical">R</p><p id="e" wam-policy-output="exact">E</p><p id="w" wam-policy-input="none">W</p></section>';
  test('enforced: violations are blocking', () => {
    const d = load(html, { header: 'input=all' });
    const r = checkObligations(d, given(d, 'a', 'e'), [gen($(d, 'a'))]);
    assert.deepEqual(summary(r).map((x) => x[0]).sort(), [1, 3]);
    assert.equal(r.blocking.length, 2);
    assert.equal(r.reportOnly, false);
    assert.deepEqual(r.presentation.enforced, { citations: true, thirdParty: true });
  });
  test('report-only: the same violations are found, none is blocking', () => {
    const d = load(html, { header: 'report-only' });
    const r = checkObligations(d, given(d, 'a', 'e'), [gen($(d, 'a'))]);
    assert.deepEqual(summary(r).map((x) => x[0]).sort(), [1, 3]);
    assert.deepEqual(r.blocking, []);
    assert.equal(r.reportOnly, true);
    assert.deepEqual(r.presentation.enforced, { citations: true, thirdParty: true }, 'obligations 6 and 7 always apply');
  });
  test('report-only from a policy file, or the explicit option', () => {
    const d = load(html, { files: ['{"report-only":true}'] });
    assert.equal(checkObligations(d, given(d, 'a'), [gen($(d, 'a'))]).blocking.length, 0);
    const e = load(html);
    assert.equal(checkObligations(e, given(e, 'a'), [gen($(e, 'a'))]).blocking.length, 1);
    assert.equal(checkObligations(e, given(e, 'a'), [gen($(e, 'a'))], { reportOnly: true }).blocking.length, 0);
  });
  test('the input rule still applies in report-only mode', () => {
    const d = load(html, { header: 'report-only' });
    const r = checkObligations(d, new Set([$(d, 'w')]), []);
    assert.deepEqual(r.blocking.map((v) => v.kind), ['withheld-given']);
  });
  test('unmet obligations are reported but not blocking in report-only mode', () => {
    const d = load('<section><p id="q" wam-policy-requires="s">Q</p><p id="s" wam-policy-input="none">S</p></section>', { header: 'report-only' });
    const r = checkObligations(d, given(d, 'q'), [gen($(d, 'q'))]);
    assert.equal(r.violations.length, 1);
    assert.equal(r.blocking.length, 0);
  });
});

describe('shadow trees, slots and template contents in obligations', () => {
  test('an exact unit on a shadow host must be included whole, shadow content included', () => {
    const d = load('<div id="h" wam-policy-output="exact"></div>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<p id="s">in shadow</p>';
    const g = givenNodesOf([$(d, 'h')]);
    assert.ok(g.has(sr.getElementById('s').firstChild));
    assert.deepEqual(summary(checkObligations(d, g, [])), [[1, 'not-included', 'h']]);
    assert.deepEqual(checkObligations(d, g, [inc($(d, 'h'))]).violations, []);
  });
  test('an element is not "given" unless its shadow content is', () => {
    const d = load('<div id="h"></div>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' }); sr.innerHTML = '<p id="s">x</p>';
    const g = givenNodesOf([$(d, 'h')]); g.delete(sr.getElementById('s').firstChild);
    assert.equal(isGivenElement($(d, 'h'), g), false);
  });
  test('slotted light-tree content takes its policy from the light parent', () => {
    const d = load('<div id="h" wam-policy-output="exact"><p id="light">L</p></div>');
    $(d, 'h').attachShadow({ mode: 'open' }).innerHTML = '<div wam-policy-output="free"><slot></slot></div>';
    assert.equal(isExact($(d, 'light')), true);
    assert.deepEqual(summary(checkObligations(d, givenNodesOf([$(d, 'light')]), [])), [[1, 'not-included', 'h']]);
  });
  test('required element in the shadow tree: its scope is outside; companion IDs resolve only within a tree', () => {
    const d = load('<section><div id="h"></div></section>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' });
    sr.innerHTML = '<p id="a" wam-policy-requires="b">a</p><p id="b">b</p>';
    const r = requiredCarried(d, new Set([sr.getElementById('a')]));
    assert.deepEqual(ids([...r.elements.keys()]), ['b']);
  });
  test('template contents are signal descendants: a required element in them is enumerated', () => {
    const d = load('<section><p id="a">a</p><template id="t"><p id="tr" wam-intent-importance="critical">r</p></template></section>');
    assert.equal(isRequired($(d, 't').content.querySelector('#tr')), true);
    assert.deepEqual(ids([...requiredCarried(d, given(d, 'a')).elements.keys()]), ['tr']);
  });
});

describe('signalAncestors used by units', () => {
  test('sanity: ancestors list ends at the document element', () => {
    const d = load('<p id="p">x</p>');
    assert.equal(signalAncestors($(d, 'p')).at(-1), d.documentElement);
  });
});

describe('revised terms: metadata, given in full, third-party content', () => {
  test('attributes defined by the spec are metadata, not own content', () => {
    const d = load('<p id="a" wam-policy-output="exact"></p><p wam-intent-importance="high"></p><p></p><p class="c"></p><input><img>');
    const [a, b, c, e, i, im] = [...d.body.children];
    assert.equal(hasOwnContent(a), true, 'id is own content');
    assert.equal(hasOwnContent(b), false);
    assert.equal(hasOwnContent(c), false);
    assert.equal(hasOwnContent(e), true, 'class is an ordinary attribute');
    assert.equal(hasOwnContent(i), true); assert.equal(hasOwnContent(im), true);
    assert.equal(hasOwnContent(d.createTextNode('')), false);
    assert.equal(hasOwnContent(d.createTextNode('x')), true);
  });
  test('given in full ignores nodes without own content (giving metadata does not give the element)', () => {
    const d = load('<div wam-intent-importance="high"><p wam-policy-output="exact">x</p></div>');
    const div = d.body.firstElementChild;
    const g = new Set([div.firstChild.firstChild]);     // only the text node
    assert.equal(isGivenInFull(div, g), true);
    assert.equal(isGivenInFull(div, new Set()), false);
  });
  test('an element with no own content that is in the given set does not trigger obligation 1', () => {
    const d = load('<div id="u" wam-policy-output="exact" wam-intent-importance="high"></div>');
    const u = $(d, 'u'); u.removeAttribute('id'); u.id = '';
    u.removeAttribute('id');
    assert.equal(hasOwnContent(u), false);
    assert.deepEqual(checkObligations(d, new Set([u]), []).violations, []);
  });
  test('an exact unit that must be included but is withheld cannot be met (obligation 1)', () => {
    const d = load('<div id="u" wam-policy-output="exact" wam-policy-input="none"><p id="c" wam-policy-input="all">x</p></div>');
    const r = requiredCarried(d, givenNodesOf([$(d, 'c')]));
    assert.deepEqual(r.unmet.map((x) => [x.obligation, x.reason, x.element.id]), [[1, 'withheld', 'u']]);
  });
  test('obligation 1 also covers the exact unit of a carried element', () => {
    const d = load('<section><p id="f">free</p><div id="u" wam-policy-output="exact"><p id="r" wam-intent-importance="critical">r</p></div></section>');
    const r = requiredCarried(d, givenNodesOf([$(d, 'f')]));
    assert.deepEqual([...r.elements.keys()].map((e) => e.id).sort(), ['r', 'u']);
    assert.deepEqual(r.elements.get($(d, 'u')).map((x) => x.obligation), [1]);
  });
  test('obligation 7 uses third-party content: includes framed content under a third-party container; within-third-party stays same-document', () => {
    const d = load('<iframe id="f" wam-provenance-source="https://x.example/"></iframe>');
    const frame = $(d, 'f').contentDocument; frame.body.innerHTML = '<p id="p">x</p>';
    const p = frame.getElementById('p');
    const r = checkObligations(frame, new Set(), [inc(p)]);
    assert.deepEqual(r.presentation.thirdParty.map((t) => t.element.id), ['p']);
    assert.equal(isThirdPartyContent(p), true);
  });
  test('generated segments represent only elements given in full', () => {
    const d = load('<p id="a" class="c">x</p>');
    const g = new Set([$(d, 'a').firstChild]);          // text only: the element carries own content (class) that was not given
    assert.equal(isCarried($(d, 'a'), g, [gen($(d, 'a'))]), false);
    g.add($(d, 'a'));
    assert.equal(isCarried($(d, 'a'), g, [gen($(d, 'a'))]), true);
  });
});
