import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  parsePolicyFile, parseWamPolicyHeader, combineSources, effectiveInput, effectiveOutput,
  effectiveMemory, isWithheld, getPagePolicy,
} from '../src/index.js';
import { load, $, grants } from '../support/helpers.js';

const doc = new JSDOM('<p></p>').window.document;
const P = (obj) => parsePolicyFile(typeof obj === 'string' ? obj : JSON.stringify(obj), { document: doc });

describe('policy file: parsing', () => {
  test('empty object is usable and gives nothing', () => {
    const s = P({});
    assert.equal(s.usable, true);
    assert.deepEqual(s.defaults, {});
  });
  test('defaults in attribute syntax; invalid strings are read as the attribute would', () => {
    const s = P({ defaults: { 'wam-policy-input': 'all', 'wam-policy-output': 'annotate', 'wam-policy-memory': 'sess' } });
    assert.equal(s.usable, true);
    assert.equal(s.defaults['wam-policy-input'], 'all');
    assert.deepEqual(grants(s.defaults['wam-policy-output']), ['annotate']);
    assert.equal(s.defaults['wam-policy-memory'], 'none');
    const t = P({ defaults: { 'wam-policy-input': 'maybe', 'wam-policy-output': 'bogus' } });
    assert.equal(t.usable, true);
    assert.equal(t.defaults['wam-policy-input'], 'none');
    assert.equal(t.defaults['wam-policy-output'].replaceable, false);
  });
  test('constraints parsed; category labels lowercased', () => {
    const s = P({ constraints: {
      'block-selectors': ['.a', 'p > b'],
      'category-rules': { Legal: { 'wam-policy-output': 'annotate' } },
      dependencies: [{ trigger: 'h1', requires: '.d' }],
    }, 'report-to': 'https://r.example', 'report-only': true });
    assert.deepEqual(s.constraints.blockSelectors, ['.a', 'p > b']);
    assert.equal(s.constraints.categoryRules[0].label, 'legal');
    assert.deepEqual(s.constraints.dependencies, [{ trigger: 'h1', requires: '.d' }]);
    assert.deepEqual(s.reportTo, ['https://r.example']);
    assert.equal(s.reportOnly, true);
  });
  test('unrecognized members are ignored, at every level', () => {
    const s = P({ extra: 1, defaults: { 'wam-policy-input': 'all', x: 1 }, constraints: { foo: [], 'block-selectors': [] } });
    assert.equal(s.usable, true);
    assert.equal(s.defaults['wam-policy-input'], 'all');
  });
});

describe('policy file: unusable', () => {
  const bad = (name, v) => test(name, () => assert.equal(P(v).usable, false, name));
  bad('invalid JSON', '{ nope');
  bad('empty text', '');
  bad('top level array', '[]');
  bad('top level null', 'null');
  bad('defaults not an object', { defaults: [] });
  bad('defaults member not a string', { defaults: { 'wam-policy-input': true } });
  bad('constraints not an object', { constraints: 'x' });
  bad('block-selectors not an array', { constraints: { 'block-selectors': '.a' } });
  bad('block-selectors member not a string', { constraints: { 'block-selectors': ['.a', 1] } });
  bad('unparseable block selector', { constraints: { 'block-selectors': ['div['] } });
  bad('empty selector', { constraints: { 'block-selectors': [''] } });
  bad('category-rules not an object', { constraints: { 'category-rules': [] } });
  bad('category rule not an object', { constraints: { 'category-rules': { legal: 'free' } } });
  bad('category rule member not a string', { constraints: { 'category-rules': { legal: { 'wam-policy-output': 1 } } } });
  bad('dependencies not an array', { constraints: { dependencies: {} } });
  bad('dependency member not a string', { constraints: { dependencies: [{ trigger: 'a', requires: 1 }] } });
  bad('dependency missing requires', { constraints: { dependencies: [{ trigger: 'a' }] } });
  bad('unparseable dependency selector', { constraints: { dependencies: [{ trigger: 'a', requires: '::::' }] } });
  bad('report-to not a string', { 'report-to': 1 });
  bad('report-only not a boolean', { 'report-only': 'yes' });
  test('cannot be fetched (null)', () => assert.equal(parsePolicyFile(null).usable, false));
  test('without a document, selectors are not validated', () => {
    assert.equal(parsePolicyFile('{"constraints":{"block-selectors":["div["]}}').usable, true);
  });
  test('an unusable policy file withholds every node of the document (input only)', () => {
    const d = load('<p id="a">x</p><p id="b" wam-policy-input="all" wam-policy-output="free">y</p>', { files: ['{ nope'] });
    assert.equal(isWithheld($(d, 'a')), true);
    assert.equal(isWithheld($(d, 'b')), true, 'even a node that sets input=all');
    assert.equal(isWithheld(d.documentElement), true);
    assert.equal(getPagePolicy(d).unusable, true);
    // output and memory are not affected by the unusable condition
    assert.equal(grants(effectiveOutput($(d, 'b'))).length, 5);
  });
  test('one unusable file among several still withholds everything', () => {
    const d = load('<p id="a">x</p>', { files: ['{}', '[]'] });
    assert.equal(isWithheld($(d, 'a')), true);
  });
  test('all usable files: nothing withheld', () => {
    const d = load('<p id="a">x</p>', { files: ['{}'] });
    assert.equal(isWithheld($(d, 'a')), false);
  });
});

describe('combining sources', () => {
  const src = (h, files = []) => combineSources([parseWamPolicyHeader(h), ...files.map((f) => P(f))]);
  test('no source: all, auto, none', () => {
    const p = combineSources([]);
    assert.equal(p.defaults['wam-policy-input'], 'all');
    assert.equal(p.defaults['wam-policy-output'].replaceable, true);
    assert.equal(grants(p.defaults['wam-policy-output']).length, 0);
    assert.equal(p.defaults['wam-policy-memory'], 'none');
  });
  test('values from several sources are tightened', () => {
    const p = src('input=all, output=(annotate add), memory=user', [
      { defaults: { 'wam-policy-input': 'none', 'wam-policy-output': 'annotate reorder', 'wam-policy-memory': 'session' } },
      { defaults: { 'wam-policy-output': 'free' } },
    ]);
    assert.equal(p.defaults['wam-policy-input'], 'none');
    assert.deepEqual(grants(p.defaults['wam-policy-output']), ['annotate']);
    assert.equal(p.defaults['wam-policy-memory'], 'session');
  });
  test('a policy file cannot loosen what the header sets', () => {
    const d = load('<p id="a">x</p>', { header: 'output=exact, input=all, memory=none', files: [JSON.stringify({ defaults: { 'wam-policy-output': 'free', 'wam-policy-memory': 'user' } })] });
    assert.equal(effectiveOutput($(d, 'a')).replaceable, false);
    assert.equal(grants(effectiveOutput($(d, 'a'))).length, 0);
    assert.equal(effectiveMemory($(d, 'a')), 'none');
  });
  test('a source that gives nothing for a key does not tighten it', () => {
    const p = src('memory=session', [{ defaults: { 'wam-policy-input': 'all' } }]);
    assert.equal(p.defaults['wam-policy-memory'], 'session');
    assert.equal(p.defaults['wam-policy-output'].replaceable, true);
  });
  test('constraints of all files apply; defaults and constraints combine independently', () => {
    const p = src('input=all', [
      { constraints: { 'block-selectors': ['.a'], dependencies: [{ trigger: 'h1', requires: '.d' }] } },
      { constraints: { 'block-selectors': ['.b'], 'category-rules': { legal: { 'wam-policy-input': 'none' } } } },
    ]);
    assert.deepEqual(p.blockSelectors, ['.a', '.b']);
    assert.equal(p.dependencies.length, 1);
    assert.equal(p.categoryRules.length, 1);
  });
  test('report-only is on if any source turns it on; every report-to is kept', () => {
    const p = src('report-to="https://a.example/"', [{ 'report-only': true, 'report-to': 'https://b.example/' }, { 'report-only': false }]);
    assert.equal(p.reportOnly, true);
    assert.deepEqual(p.reportTo, ['https://a.example/', 'https://b.example/']);
    assert.equal(src('input=all', [{ 'report-only': false }]).reportOnly, false);
  });
  test('an unusable file contributes nothing but the unusable flag', () => {
    const p = combineSources([parseWamPolicyHeader('memory=user'), P('{')]);
    assert.equal(p.unusable, true);
    assert.equal(p.defaults['wam-policy-memory'], 'user');
  });
  test('block-selector constraint withholds matching content; header block does not exist', () => {
    const d = load('<div class="x"><p id="a">x</p></div><p id="b">y</p>', { files: [JSON.stringify({ constraints: { 'block-selectors': ['.x'] } })] });
    assert.equal(isWithheld($(d, 'a')), true);
    assert.equal(isWithheld($(d, 'b')), false);
  });
});

describe('spec defects found while implementing', () => {
  test('SPEC DEFECT: a policy file named by <link> can loosen output and memory, although the spec says it "can only make policy more restrictive"', () => {
    const files = [JSON.stringify({ defaults: { 'wam-policy-output': 'free', 'wam-policy-memory': 'user' } })];
    const plain = load('<link rel="wam-policy" href="/p.json"><p id="a">x</p>');
    const linked = load('<link rel="wam-policy" href="/p.json"><p id="a">x</p>', { files });
    // Without the file: auto (no grants) and memory none.
    assert.equal(grants(effectiveOutput($(plain, 'a'))).length, 0);
    assert.equal(effectiveMemory($(plain, 'a')), 'none');
    // The "Combining sources" algorithm tightens only the values that sources give; with one source the
    // page default is that value, which is looser than the implicit default.
    assert.equal(grants(effectiveOutput($(linked, 'a'))).length, 5);
    assert.equal(effectiveMemory($(linked, 'a')), 'user');
  });
});
