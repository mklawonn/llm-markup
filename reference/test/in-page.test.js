import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkOperation, checkInsertedContent, snapshotBeforeChange, checkAfterChange, checkChange, checkAnnotateResult,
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
  test('required element emptied (had child nodes, has none)', () => {
    const r = run(fresh(), (d) => { $(d, 'crit').replaceChildren(); });
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind]), [[1, 'emptied']]);
  });
  test('"emptied" means no child nodes: whitespace-only text is not emptied; an element empty before is not emptied', () => {
    assert.equal(run(fresh(), (d) => { $(d, 'crit').textContent = '  '; }).ok, true);
    const d = load('<p id="p" wam-intent-importance="critical"></p>');
    assert.equal(run(d, () => {}).ok, true);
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
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind]), [[2, 'emptied']]);
  });
  test('holder removed with its companion: nothing to check', () => {
    assert.equal(run(fresh(), (d) => { $(d, 'q').remove(); $(d, 'who').remove(); }).ok, true);
  });
  test('companion emptied of an image child is emptied', () => {
    const d = load('<p id="a" wam-policy-requires="b">x</p><p id="b"><img src="x.png" alt=""></p>');
    assert.equal(run(d, () => {}).ok, true);
    assert.equal(run(d, () => $(d, 'b').replaceChildren()).ok, false);
  });
  test('companions are those named before the change: a new holder after the change adds nothing', () => {
    const d = fresh();
    const r = run(d, () => { $(d, 'other').setAttribute('wam-policy-requires', 'nope'); });
    assert.equal(r.ok, true);
  });

  test('dependency target removed while the trigger remains', () => {
    const r = run(fresh(), (d) => $(d, 'dep').remove());
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind, v.element.id, v.trigger.id]), [[3, 'missing', 'dep', 'trig']]);
  });
  test('dependency target emptied', () => {
    const r = run(fresh(), (d) => { $(d, 'dep').textContent = ''; });
    assert.deepEqual(r.violations.map((v) => [v.condition, v.kind]), [[3, 'emptied']]);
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
    const d = load(html, { header: 'report-only', files: [files[0].replace(/^\{/, '{"report-only":true,')] });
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
    const d = load('<p id="p">x</p>', { files: ['{"report-only":true}'] });
    const e = load('<p id="p">x</p>', { head: '<link rel="wam-policy" href="/p.json">', files: ['{"report-only":true}'] });
    assert.equal(op(e, 'add', 'p').permitted, true);
    const f = load('<p id="p">x</p>', { header: 'input=all', files: ['{"report-only":true}'] });
    assert.equal(op(f, 'add', 'p').permitted, false, 'the header source does not turn it on');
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
    assert.deepEqual(checkInsertedContent(frag('<p wam-provenance-operation="generate">a</p>')), []);
    assert.deepEqual(checkInsertedContent(frag('<p wam-provenance-source="" wam-provenance-citation="c">a</p>')).map((v) => v.attribute), ['wam-provenance-source', 'wam-provenance-citation']);
  });
  test('nested', () => assert.equal(checkInsertedContent(frag('<div><div><script></script></div></div>')).length, 1));
});

describe('annotate limits and insert limits', () => {
  const files = [JSON.stringify({ constraints: { 'block-selectors': ['span.x', 'mark'] } })];
  test('Annotate that wraps text without changing text or selector matches', () => {
    const d = load('<p id="p" wam-policy-output="annotate">hello world</p>', { files });
    const before = snapshotBeforeChange(d, { annotate: $(d, 'p') });
    const m = d.createElement('em'); m.textContent = 'hello';
    $(d, 'p').firstChild.splitText(5); $(d, 'p').firstChild.replaceWith(m);
    assert.deepEqual(checkAnnotateResult(before), []);
  });
  test('Annotate must not change the text', () => {
    const d = load('<p id="p" wam-policy-output="annotate">hello</p>', { files });
    const before = snapshotBeforeChange(d, { annotate: $(d, 'p') });
    $(d, 'p').textContent = 'bye';
    assert.deepEqual(checkAnnotateResult(before).map((v) => v.code), ['text-changed']);
  });
  test('Annotate must not change which elements match a selector list of the constraints', () => {
    const d = load('<p id="p" wam-policy-output="annotate">hello</p>', { files });
    const before = snapshotBeforeChange(d, { annotate: $(d, 'p') });
    $(d, 'p').className = 'x';
    const w = d.createElement('mark'); w.textContent = 'hello'; $(d, 'p').replaceChildren(w);
    const codes = checkAnnotateResult(before).map((v) => v.code);
    assert.deepEqual(codes, ['selector-match-changed']);   // the new <mark> matches `mark`
  });
  test('Annotate that makes an element match (class change) is refused', () => {
    const d = load('<span id="s" wam-policy-output="annotate">a</span>', { files });
    const before = snapshotBeforeChange(d, { annotate: $(d, 's') });
    $(d, 's').className = 'x';
    assert.deepEqual(checkAnnotateResult(before).map((v) => v.element.id), ['s']);
  });
  const frag = (d, html) => { const t = d.createElement('template'); t.innerHTML = html; return t.content; };
  test('inserted content must not reuse an ID already in the same tree', () => {
    const d = load('<div id="t" wam-policy-output="add"><p id="a">x</p></div>');
    assert.deepEqual(checkInsertedContent(frag(d, '<p id="b">y</p>'), { target: $(d, 't') }), []);
    assert.deepEqual(checkInsertedContent(frag(d, '<p id="a">y</p>'), { target: $(d, 't') }).map((v) => v.code), ['duplicate-id']);
    assert.deepEqual(checkInsertedContent(frag(d, '<p id="n">1</p><p id="n">2</p>'), { target: $(d, 't') }).map((v) => v.code), ['duplicate-id']);
  });
  test('an ID freed by the same change (Replace removes its holder) may be reused', () => {
    const d = load('<div id="t" wam-policy-output="replace"><p id="a">x</p></div>');
    assert.deepEqual(checkInsertedContent(frag(d, '<p id="a">y</p>'), { target: $(d, 't'), removes: [$(d, 'a')] }), []);
  });
  test('Add and Replace insert elements: a text node as a direct child is not an element', () => {
    const d = load('<div id="t"></div>');
    assert.deepEqual(checkInsertedContent(frag(d, 'bare text<p>ok</p>')).map((v) => v.code), ['not-an-element']);
  });
  test('Replace: signal descendants (shadow, template contents) of the target must remain too', () => {
    const d = load('<div id="r" wam-policy-output="replace"><div id="h"></div></div>');
    const sr = $(d, 'h').attachShadow({ mode: 'open' });
    sr.innerHTML = '<p id="s" wam-policy-output="exact">kept</p>';
    const r = op(d, 'replace', 'r', { removes: [$(d, 'h')] });
    assert.deepEqual(r.mustRemain.map((e) => e.id), ['s']);
    assert.equal(r.permitted, false, 'removing the host removes its shadow content from the signal subtree');
  });
});
