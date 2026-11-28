// One test per worked example in the specification, named after the example id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOperation, parseWamPolicyHeader, effectiveOutput, effectiveInput, isWithheld, isExact,
  isReplaceable, pageGrants, isRequired, checkOperation, checkObligations, givenNodesOf,
  exactInclusion, generatedSegment, requiredCarried, importanceOf,
} from '../src/index.js';
import { load, $, grants } from '../support/helpers.js';

const INTRO = `
<article>
  <h1 id="h">Council audit: what we know</h1>
  <p id="report">Our reporting on the audit so far.</p>
  <blockquote id="q1" wam-policy-output="exact" wam-policy-requires="q1-who">
    The funds were misappropriated.
  </blockquote>
  <p id="q1-who" wam-policy-output="exact">
    So claimed the opposition leader, who provided no evidence.
  </p>
  <p id="disclaimer" wam-intent-importance="critical" wam-policy-output="exact"
     wam-intent-category="disclaimer">
    No finding of wrongdoing has been made.
  </p>
  <aside id="note" wam-policy-input="none">Editor's note, not for publication.</aside>
</article>`;

function intro() {
  const doc = load(INTRO);
  const g = givenNodesOf(['h', 'report', 'q1', 'q1-who'].map((i) => $(doc, i)));
  return { doc, g };
}

test('example-intro', () => {
  const { doc, g } = intro();
  assert.equal(isWithheld($(doc, 'note')), true, 'editor note is not given to the model');
  assert.equal(isExact($(doc, 'q1')), true);
  assert.equal(isExact($(doc, 'q1-who')), true);
  assert.equal(isExact($(doc, 'disclaimer')), true);
  assert.equal(isRequired($(doc, 'disclaimer')), true);
  assert.equal(isReplaceable($(doc, 'report')), true, 'reporting paragraph can be summarized freely');
  // compliant summary: quotation + attribution + disclaimer exact, report summarized
  const ok = [generatedSegment($(doc, 'h'), $(doc, 'report')), exactInclusion($(doc, 'q1')),
    exactInclusion($(doc, 'q1-who')), exactInclusion($(doc, 'disclaimer'))];
  assert.deepEqual(checkObligations(doc, g, ok).violations, []);
  // disclaimer missing, attribution missing, quotation paraphrased: each is a violation
  const noDisclaimer = checkObligations(doc, g, ok.slice(0, 3));
  assert.deepEqual(noDisclaimer.violations.map((v) => [v.obligation, v.element.id]), [[3, 'disclaimer']]);
  const noWho = checkObligations(doc, g, [ok[0], ok[1], ok[3]]);
  assert.ok(noWho.violations.some((v) => v.obligation === 4 && v.element.id === 'q1-who'));
  const paraphrase = checkObligations(doc, g, [ok[0], generatedSegment($(doc, 'q1')), ok[2], ok[3]]);
  assert.ok(paraphrase.violations.some((v) => v.obligation === 1 && v.element.id === 'q1'));
});

test('example-operation', () => {
  const entries = parseOperation('replace:simplified-language annotate:highlighted-dates');
  assert.deepEqual(entries.map((e) => [e.name, e.explanation, e.valid]), [
    ['replace', 'simplified-language', true],
    ['annotate', 'highlighted-dates', true],
  ]);
});

test('example-header', () => {
  const h = parseWamPolicyHeader('output=(annotate add), memory=session, policy="/wam-policy.json"', 'https://example.com/a/b');
  assert.equal(h.parsed, true);
  assert.deepEqual(grants(h.defaults['wam-policy-output']), ['add', 'annotate']);
  assert.equal(h.defaults['wam-policy-output'].replaceable, true, 'page default list of grants stays replaceable in derived output');
  assert.equal(h.defaults['wam-policy-memory'], 'session');
  assert.equal('wam-policy-input' in h.defaults, false);
  assert.equal(h.policyUrl, 'https://example.com/wam-policy.json');
});

test('example-nearest', () => {
  const doc = load(`
<article wam-policy-output="exact">
  <p id="a">The ruling, word for word.</p>
  <section wam-policy-output="replace">
    <p id="b">Our commentary.</p>
  </section>
  <p id="c" wam-policy-output="annotate">A key passage.</p>
</article>
<p id="d">A paragraph with no marking.</p>`);
  const out = (id) => effectiveOutput($(doc, id));
  assert.deepEqual(grants(out('a')), []);   assert.equal(isExact($(doc, 'a')), true);
  assert.deepEqual(grants(pageGrants($(doc, 'b'))), ['replace']); assert.equal(isReplaceable($(doc, 'b')), true);
  assert.deepEqual(grants(pageGrants($(doc, 'c'))), ['annotate']); assert.equal(isExact($(doc, 'c')), true);
  assert.deepEqual(grants(pageGrants($(doc, 'd'))), []); assert.equal(isReplaceable($(doc, 'd')), true);
});

test('example-third-party', () => {
  const doc = load(`
<article wam-policy-output="annotate">
  <div wam-provenance-source="" wam-provenance-citation="Reader comments">
    <p id="e" wam-policy-output="free" wam-intent-importance="critical">First!</p>
    <p id="f" wam-policy-input="none">A comment hidden by its writer.</p>
  </div>
</article>`);
  assert.deepEqual(grants(pageGrants($(doc, 'e'))), ['annotate']);
  assert.equal(isExact($(doc, 'e')), true);
  assert.equal(isRequired($(doc, 'e')), false);
  assert.equal(importanceOf($(doc, 'e')), 'normal');
  assert.equal(isWithheld($(doc, 'f')), true);
});

test('example-category-rule', () => {
  const doc = load(`
<section wam-intent-category="legal" wam-policy-output="free">
  <p id="g">Clause 1.</p>
</section>`, { files: [JSON.stringify({ constraints: { 'category-rules': { legal: { 'wam-policy-output': 'annotate' } } } })] });
  assert.deepEqual(grants(pageGrants($(doc, 'g'))), ['annotate']);
  assert.equal(isExact($(doc, 'g')), true);
});

test('example-in-page', () => {
  const doc = load(`
<ul id="jobs" wam-policy-output="reorder">
  <li id="j1">Engineer, 90,000</li>
  <li id="j2">Designer, 95,000</li>
</ul>
<div id="notes" wam-policy-output="replace">
  <p id="n1">Background.</p>
  <p id="n2" wam-policy-output="exact">Figures are provisional.</p>
</div>`);
  const ok = (type, id, extra) => checkOperation({ type, target: $(doc, id), ...extra });
  assert.equal(ok('reorder', 'jobs').permitted, true);
  assert.equal(ok('replace', 'j1').permitted, false);
  const rep = ok('replace', 'notes');
  assert.equal(rep.permitted, true);
  assert.deepEqual(rep.mustRemain.map((e) => e.id), ['n2']);       // #n2 must remain unchanged
  assert.equal(ok('replace', 'notes', { removes: [$(doc, 'n1')] }).permitted, true);   // #n1 can be removed
  assert.equal(ok('replace', 'notes', { removes: [$(doc, 'n2')] }).permitted, false);
  assert.equal(ok('add', 'notes').permitted, false);
});

test('example-derived', () => {
  const { doc, g } = intro();
  const segs = [generatedSegment($(doc, 'h'), $(doc, 'report')), exactInclusion($(doc, 'q1')),
    exactInclusion($(doc, 'q1-who')), exactInclusion($(doc, 'disclaimer'))];
  const r = checkObligations(doc, g, segs);
  assert.deepEqual(r.violations, []);
  // the obligation set: q1-who (ob 4) and disclaimer (ob 3), both exact inclusions
  const req = requiredCarried(doc, g);
  // q1 (given, exact: obligation 1), q1-who (obligation 4, and 1 once carried), disclaimer (obligation 3)
  assert.deepEqual([...req.elements.keys()].map((e) => e.id).sort(), ['disclaimer', 'q1', 'q1-who']);
  assert.deepEqual([...req.exactOnly].map((e) => e.id).sort(), ['disclaimer', 'q1', 'q1-who']);
  assert.deepEqual(req.elements.get($(doc, 'q1')).map((x) => x.obligation), [1]);
  assert.deepEqual(req.elements.get($(doc, 'disclaimer')).map((x) => x.obligation).sort(), [1, 3]);
  assert.deepEqual(req.elements.get($(doc, 'q1-who')).map((x) => x.obligation).sort(), [1, 4]);
  assert.equal(req.unmet.length, 0);
  assert.equal(isWithheld($(doc, 'note')), true);
});

const UNMET = `<section>
  <blockquote id="q2" wam-policy-requires="src2">Sales doubled.</blockquote>
  <p id="src2" wam-policy-input="none">According to an internal memo.</p>
</section>`;

test('example-unmet', () => {
  const doc = load(UNMET);
  assert.equal(isWithheld($(doc, 'src2')), true);
  // using #q2 cannot satisfy obligation 4
  const using = givenNodesOf([$(doc, 'q2')]);
  const bad = checkObligations(doc, using, [exactInclusion($(doc, 'q2'))]);
  assert.deepEqual(bad.violations.map((v) => [v.obligation, v.kind, v.reason, v.element.id]), [[4, 'cannot-be-met', 'withheld', 'src2']]);
  assert.equal(requiredCarried(doc, using).unmet.length, 1);
  // producing the output without #q2 is fine
  const without = checkObligations(doc, new Set(), []);
  assert.deepEqual(without.violations, []);
});
