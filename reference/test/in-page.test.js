import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkOperation, checkInsertedContent, snapshotBeforeChange, checkAfterChange, checkChange, isNonEmpty,
} from '../src/index.js';
import { load, $ } from '../support/helpers.js';

const op = (d, type, id, extra = {}, options) => checkOperation({ type, target: $(d, id), ...extra }, options);
const codes = (r) => r.reasons.map((x) => `${x.code}:${x.grant ?? ''}:${x.element.id}`);

describe('in-page operations: permitted when the grant is in the page grants', () => {
  const d = load(`
<div id="an" wam-policy-output="annotate"><p id="an-c">x</p></div>
<div id="ro" wam-policy-output="reorder"><p>1</p><p>2</p></div>
<div id="ad" wam-policy-output="add"></div>
<form wam-policy-output="fill"><input id="inp"><select id="sel"><option id="opt">a</option></select><textarea id="ta"></textarea></form>
<div id="rp" wam-policy-output="replace"><p id="rp-c">x</p></div>
<div id="fr" wam-policy-output="free"><p id="fr-c">x</p></div>
<div id="ex" wam-policy-output="exact"><p id="ex-c">x</p></div>
<p id="def">default auto</p>`);
  const grantFor = { annotate: 'an', reorder: 'ro', add: 'ad', fill: 'inp', replace: 'rp' };
  for (const [type, id] of Object.entries(grantFor)) {
    test(`${type}: permitted with the grant`, () => {
      const r = op(d, type, id);
      assert.equal(r.permitted, true); assert.equal(r.wouldRefuse, false); assert.deepEqual(r.reasons, []);
    });
    test(`${type}: refused on content with exact, auto and other-grant values`, () => {
      for (const t of ['ex', 'def', 'ex-c']) {
        if (type === 'fill') continue;
        const r = op(d, type, t);
        assert.equal(r.permitted, false, `${type} on ${t}`);
        assert.deepEqual(codes(r), [`missing-grant:${type}:${t}`]);
      }
    });
  }
  test('a grant does not imply another', () => {
    for (const [type, id] of Object.entries(grantFor)) {
      for (const other of Object.keys(grantFor)) {
        if (other === type || other === 'fill' || type === 'fill') continue;
        assert.equal(op(d, other, id).permitted, false, `${other} on the ${type} element`);
      }
    }
    assert.equal(op(d, 'fill', 'rp').permitted, false);
  });
  test('free permits all five (fill on a control inside it)', () => {
    const f = load('<div wam-policy-output="free"><p id="p">x</p><input id="i"></div>');
    for (const t of ['annotate', 'reorder', 'add', 'replace']) assert.equal(op(f, t, 'p').permitted, true, t);
    assert.equal(op(f, 'fill', 'i').permitted, true);
  });
  test('grants are inherited from the nearest ancestor', () => {
    assert.equal(op(d, 'annotate', 'an-c').permitted, true);
    assert.equal(op(d, 'replace', 'rp-c').permitted, true);
    assert.equal(op(d, 'add', 'an-c').permitted, false);
  });
  test('fill: input, select, textarea, option; not on a non-control', () => {
    const f = load('<div wam-policy-output="fill"><input id="i"><select id="s"><option id="o">a</option></select><textarea id="t"></textarea><p id="p">x</p></div>');
    for (const id of ['i', 's', 't', 'o']) assert.equal(op(f, 'fill', id).permitted, true, id);
    const r = op(f, 'fill', 'p');
    assert.equal(r.permitted, false);
    assert.equal(r.reasons[0].code, 'not-form-control');
  });
  test('fill refused on a control without the grant', () => {
    const f = load('<div wam-policy-output="annotate"><input id="i"></div>');
    assert.equal(op(f, 'fill', 'i').permitted, false);
  });
});

describe('annotate: every touched element needs the grant', () => {
  const d = load(`<div id="a" wam-policy-output="annotate"><p id="b">x</p><p id="c" wam-policy-output="exact">y</p>
    <p id="w" wam-policy-input="none">z</p></div>`);
  test('permitted when all touched elements have annotate', () => {
    assert.equal(op(d, 'annotate', 'a', { touched: [$(d, 'b')] }).permitted, true);
  });
  test('refused when a touched descendant lacks it', () => {
    const r = op(d, 'annotate', 'a', { touched: [$(d, 'b'), $(d, 'c')] });
    assert.equal(r.permitted, false);
    assert.deepEqual(codes(r), ['missing-grant:annotate:c']);
  });
  test('refused on withheld content (withheld nodes have no page grants)', () => {
    assert.equal(op(d, 'annotate', 'w').permitted, false);
  });
});

describe('replace: descendants without replace must remain', () => {
  const d = load(`<div id="r" wam-policy-output="replace"><p id="a">a</p>
    <div id="b" wam-policy-output="annotate"><p id="b1">b1</p></div>
    <p id="w" wam-policy-input="none">w</p></div>`);
  test('mustRemain lists descendants whose own page grants lack replace (incl. nested and withheld)', () => {
    const r = op(d, 'replace', 'r');
    assert.deepEqual(r.mustRemain.map((e) => e.id).sort(), ['b', 'b1', 'w']);
  });
  test('removing replaceable content is permitted', () => {
    assert.equal(op(d, 'replace', 'r', { removes: [$(d, 'a')] }).permitted, true);
  });
  test('removing or containing a must-remain element is refused', () => {
    assert.equal(op(d, 'replace', 'r', { removes: [$(d, 'b')] }).permitted, false);
    assert.equal(op(d, 'replace', 'r', { removes: [$(d, 'w')] }).permitted, false);
    // a removed node that contains a must-remain element also counts
    assert.equal(op(d, 'replace', 'r', { removes: [$(d, 'r')] }).permitted, false);
  });
});

describe('in-page operations: other documents and cases', () => {
  test('non-WAM document: no requirements', () => {
    const d = load('<p id="p">x</p>');
    const r = op(d, 'replace', 'p');
    assert.equal(r.applicable, false); assert.equal(r.permitted, true);
  });
  test('a header makes unmarked content refuse changes', () => {
    const d = load('<p id="p">x</p>', { header: 'input=all' });
    assert.equal(op(d, 'add', 'p').permitted, false);
  });
  test('page default from the header grants operations', () => {
    const d = load('<p id="p">x</p>', { header: 'output=(annotate add)' });
    assert.equal(op(d, 'add', 'p').permitted, true);
    assert.equal(op(d, 'replace', 'p').permitted, false);
  });
  test('third-party content cannot gain grants', () => {
    const d = load('<div wam-policy-output="exact"><section wam-provenance-source=""><p id="p" wam-policy-output="free">x</p></section></div>');
    assert.equal(op(d, 'replace', 'p').permitted, false);
  });
  test('unknown operation is a programming error', () => {
    const d = load('<p id="p">x</p>');
    assert.throws(() => op(d, 'delete', 'p'), TypeError);
  });
});

describe('conditions after a change', () => {
  const html = `<article>
    <p id="crit" wam-intent-importance="critical">Keep me</p>
    <blockquote id="q" wam-policy-requires="who">Quote</blockquote>
    <p id="who">Attribution</p>
    <h2 id="trig">Heading</h2><p id="dep">Dependent</p><p id="other">Other</p>
  </article>`;
  const files = [JSON.stringify({ constraints: { dependencies: [{ trigger: 'h2', requires: '#dep' }] } })];
  const fresh = () => load(html, { files });
  const run = (d, change, options) => checkChange(d, () => change(d), options);

  test('no change: ok', () => assert.equal(run(fresh(), () => {}).ok, true));
  test('unrelated change: ok', () => assert.equal(run(fresh(), (d) => $(d, 'other').remove()).ok, true));

  test('required element removed', () => {
    const r = run(fresh(), (d) => $(d, 'crit').remove());
    assert.equal(r.ok, false);
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind, v.element.id]), [[1, 'missing', 'crit']]);
  });
  test('required element emptied (whitespace only is empty)', () => {
    const r = run(fresh(), (d) => { $(d, 'crit').textContent = '  \n '; });
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind]), [[1, 'empty']]);
  });
  test('required element rewritten but non-empty: ok', () => {
    assert.equal(run(fresh(), (d) => { $(d, 'crit').textContent = 'Shorter'; }).ok, true);
  });
  test('required element with a different invalid importance value counts as required', () => {
    const d = load('<p id="p" wam-intent-importance="urgent">x</p>');
    assert.equal(run(d, () => $(d, 'p').remove()).ok, false);
  });
  test('required element moved elsewhere is still in the document', () => {
    assert.equal(run(fresh(), (d) => d.body.append($(d, 'crit'))).ok, true);
  });
  test('required element in third-party content is not required', () => {
    const d = load('<div wam-provenance-source=""><p id="p" wam-intent-importance="critical">x</p></div>');
    assert.equal(run(d, () => $(d, 'p').remove()).ok, true);
  });
  test('required element newly added by the change is not covered (only those present before)', () => {
    const d = fresh();
    const r = run(d, () => { const p = d.createElement('p'); p.setAttribute('wam-intent-importance', 'critical'); d.body.append(p); });
    assert.equal(r.ok, true);
  });

  test('named companion removed', () => {
    const r = run(fresh(), (d) => $(d, 'who').remove());
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind, v.element.id, v.holder.id]), [[2, 'missing', 'who', 'q']]);
  });
  test('named companion emptied', () => {
    const r = run(fresh(), (d) => { $(d, 'who').replaceChildren(); });
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind]), [[2, 'empty']]);
  });
  test('holder removed with its companion: nothing to check', () => {
    assert.equal(run(fresh(), (d) => { $(d, 'q').remove(); $(d, 'who').remove(); }).ok, true);
  });
  test('companion containing only an image is not empty', () => {
    const d = load('<p id="a" wam-policy-requires="b">x</p><p id="b"><img src="x.png" alt=""></p>');
    assert.equal(run(d, () => {}).ok, true);
    assert.equal(isNonEmpty($(d, 'b')), true);
  });

  test('dependency target removed while the trigger remains', () => {
    const r = run(fresh(), (d) => $(d, 'dep').remove());
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind, v.element.id, v.trigger.id]), [[3, 'missing', 'dep', 'trig']]);
  });
  test('dependency target emptied', () => {
    const r = run(fresh(), (d) => { $(d, 'dep').textContent = ''; });
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind]), [[3, 'empty']]);
  });
  test('dependency: trigger removed too means no obligation', () => {
    assert.equal(run(fresh(), (d) => { $(d, 'trig').remove(); $(d, 'dep').remove(); }).ok, true);
  });
  test('dependency: only the required elements in the trigger\'s scope', () => {
    const d = load(`<section><h2 id="t1">a</h2><p class="d" id="d1">x</p></section><section><h2 id="t2">b</h2><p class="d" id="d2">y</p></section>`,
      { files: [JSON.stringify({ constraints: { dependencies: [{ trigger: 'h2', requires: '.d' }] } })] });
    const r = run(d, () => { $(d, 'd2').remove(); $(d, 't2').remove(); });
    assert.equal(r.ok, true, 'section 2 has neither trigger nor target left; section 1 intact');
    const d2 = load(`<section><h2 id="t1">a</h2><p class="d" id="d1">x</p></section><section><h2 id="t2">b</h2><p class="d" id="d2">y</p></section>`,
      { files: [JSON.stringify({ constraints: { dependencies: [{ trigger: 'h2', requires: '.d' }] } })] });
    const r2 = run(d2, () => $(d2, 'd2').remove());
    assert.deepEqual(r2.violations.map((v) => v.element.id), ['d2']);
  });

  test('snapshot and check can be split around an arbitrary change', () => {
    const d = fresh();
    const before = snapshotBeforeChange(d);
    $(d, 'crit').remove();
    assert.equal(checkAfterChange(before).mustRevert, true);
  });

  test('report-only: the same violations are found, but nothing must be reverted', () => {
    const d = load(html, { files: [...files, JSON.stringify({ 'report-only': true })] });
    const r = run(d, () => $(d, 'crit').remove());
    assert.equal(r.reportOnly, true);
    assert.equal(r.violations.length, 1);
    assert.equal(r.enforced, false);
    assert.equal(r.mustRevert, false);
    // explicit option overrides the document
    const e = load(html, { files });
    assert.equal(run(e, () => $(e, 'crit').remove(), { reportOnly: true }).mustRevert, false);
  });
});

describe('report-only: permission checks', () => {
  const doc = (ro) => load('<p id="p" wam-policy-output="exact">x</p>', { header: ro ? 'report-only' : 'input=all' });
  test('enforced: refused', () => {
    const r = op(doc(false), 'replace', 'p');
    assert.deepEqual([r.permitted, r.wouldRefuse, r.reportOnly], [false, true, false]);
  });
  test('report-only: carried out, but reported as if refused', () => {
    const r = op(doc(true), 'replace', 'p');
    assert.deepEqual([r.permitted, r.wouldRefuse, r.reportOnly], [true, true, true]);
    assert.equal(r.reasons.length, 1);
  });
  test('report-only from a policy file', () => {
    const d = load('<p id="p">x</p>', { files: ['{"report-only":true}'], header: 'input=all' });
    assert.equal(op(d, 'add', 'p').permitted, true);
  });
  test('report-only does not apply to a permitted operation (nothing to report)', () => {
    const d = load('<p id="p" wam-policy-output="add">x</p>', { header: 'report-only' });
    const r = op(d, 'add', 'p');
    assert.deepEqual([r.permitted, r.wouldRefuse], [true, false]);
  });
});

describe('inserted content (enforced even in report-only mode)', () => {
  const frag = (html) => { const d = load(''); const t = d.createElement('template'); t.innerHTML = html; return t.content; };
  test('clean content', () => assert.deepEqual(checkInsertedContent(frag('<p class="x">hi <b>there</b></p>')), []));
  test('script element', () => assert.equal(checkInsertedContent(frag('<script>1</script>'))[0].code, 'script-element'));
  test('event handler attribute', () => assert.equal(checkInsertedContent(frag('<p onclick="x()">a</p>'))[0].code, 'event-handler'));
  test('javascript: URL, with whitespace and case tricks', () => {
    assert.equal(checkInsertedContent(frag('<a href="JaVa\tScript:alert(1)">a</a>'))[0].code, 'javascript-url');
    assert.equal(checkInsertedContent(frag('<a href="https://x.example/">a</a>')).length, 0);
  });
  test('WAM attributes other than the provenance ones the user agent writes', () => {
    assert.deepEqual(checkInsertedContent(frag('<p wam-policy-output="free" wam-intent-importance="critical">a</p>')).map((v) => v.attribute), ['wam-policy-output', 'wam-intent-importance']);
    assert.deepEqual(checkInsertedContent(frag('<p wam-provenance-operation="generate" wam-provenance-source="" wam-provenance-citation="c">a</p>')), []);
  });
  test('nested', () => assert.equal(checkInsertedContent(frag('<div><div><script></script></div></div>')).length, 1));
});
