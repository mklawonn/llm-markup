import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseInput, parseOutput, parseMemory, parseImportance, parseRequires, parseCategories,
  parseOperation, parseSource, tightenInput, tightenMemory, tightenOutput, GRANTS,
} from '../src/index.js';
import { grants } from '../support/helpers.js';

const out = (v) => { const p = parseOutput(v); return [grants(p), p.replaceable]; };

describe('wam-policy-input', () => {
  test('all and none, ASCII case-insensitive', () => {
    assert.equal(parseInput('all'), 'all');
    assert.equal(parseInput('ALL'), 'all');
    assert.equal(parseInput('None'), 'none');
  });
  test('any other value, including empty, is none', () => {
    for (const v of ['', ' ', 'yes', 'true', 'allow', 'all none']) assert.equal(parseInput(v), 'none', JSON.stringify(v));
  });
  test('leading and trailing ASCII whitespace is ignored', () => {
    assert.equal(parseInput(' all'), 'all');
    assert.equal(parseInput('\tALL\n'), 'all');
  });
});

describe('wam-policy-memory', () => {
  test('keywords', () => {
    assert.equal(parseMemory('none'), 'none');
    assert.equal(parseMemory(' Session '), 'session');
    assert.equal(parseMemory('USER'), 'user');
  });
  test('other values are none', () => {
    for (const v of ['', 'forever', 'session user']) assert.equal(parseMemory(v), 'none');
  });
});

describe('wam-policy-output', () => {
  test('keywords map to the output policies in the spec table', () => {
    assert.deepEqual(out('auto'), [[], true]);
    assert.deepEqual(out('exact'), [[], false]);
    assert.deepEqual(out('free'), [[...GRANTS].sort(), true]);
    assert.deepEqual(out('FREE'), [[...GRANTS].sort(), true]);
  });
  test('grant list: listed grants; replaceable only when replace is listed', () => {
    assert.deepEqual(out('annotate'), [['annotate'], false]);
    assert.deepEqual(out('annotate add'), [['add', 'annotate'], false]);
    assert.deepEqual(out('replace'), [['replace'], true]);
    assert.deepEqual(out('reorder  REPLACE\tfill'), [['fill', 'reorder', 'replace'], true]);
    assert.deepEqual(out('annotate annotate'), [['annotate'], false]);
  });
  test('empty or whitespace-only value is exact', () => {
    assert.deepEqual(out(''), [[], false]);
    assert.deepEqual(out('  \n '), [[], false]);
  });
  test('an undefined token makes the whole value exact', () => {
    assert.deepEqual(out('annotate bogus'), [[], false]);
    assert.deepEqual(out('frobnicate'), [[], false]);
    assert.deepEqual(out('annotate;add'), [[], false]);
  });
  test('combining auto, exact or free with another token is exact', () => {
    assert.deepEqual(out('auto annotate'), [[], false]);
    assert.deepEqual(out('free replace'), [[], false]);
    assert.deepEqual(out('exact add'), [[], false]);
    assert.deepEqual(out('auto exact'), [[], false]);
    assert.deepEqual(out('free free'), [[...GRANTS].sort(), true]); // a token that appears more than once counts once
  });
});

describe('wam-intent-importance', () => {
  test('keywords, case-insensitive', () => {
    for (const k of ['critical', 'high', 'normal', 'low', 'background']) assert.equal(parseImportance(k.toUpperCase()), k);
  });
  test('other values, including empty, are critical', () => {
    for (const v of ['', 'urgent', 'high low']) assert.equal(parseImportance(v), 'critical');
    assert.equal(parseImportance('  high\n'), 'high');
  });
});

describe('list-valued attributes', () => {
  test('requires: ASCII-whitespace-separated IDs, compared exactly (case kept)', () => {
    assert.deepEqual(parseRequires(' a  B\tc\n'), ['a', 'B', 'c']);
    assert.deepEqual(parseRequires('a a b'), ['a', 'b'], 'a token that appears more than once counts once');
    assert.deepEqual(parseRequires(''), []);
  });
  test('category: labels lowercased', () => {
    assert.deepEqual(parseCategories('Legal quote LEGAL'), ['legal', 'quote']);
  });
  test('operation: names, optional explanation, malformed entries flagged not dropped', () => {
    const e = parseOperation('include generate:summary add:Bad replace: fly annotate:ok-1');
    assert.deepEqual(e.map((x) => [x.name, x.explanation, x.valid]), [
      ['include', null, true], ['generate', 'summary', true], ['add', 'Bad', false],
      ['replace', '', false], ['fly', null, false], ['annotate', 'ok-1', true],
    ]);
  });
  test('source: empty value allowed; URL resolved', () => {
    assert.deepEqual(parseSource('', 'https://a.example/'), { empty: true, url: null });
    assert.equal(parseSource('/x', 'https://a.example/p').url, 'https://a.example/x');
  });
});

describe('tighten', () => {
  test('input', () => {
    assert.equal(tightenInput('all', 'all'), 'all');
    assert.equal(tightenInput('all', 'none'), 'none');
    assert.equal(tightenInput('none', 'all'), 'none');
  });
  test('memory takes the earlier of none, session, user', () => {
    assert.equal(tightenMemory('user', 'session'), 'session');
    assert.equal(tightenMemory('user', 'none'), 'none');
    assert.equal(tightenMemory('session', 'session'), 'session');
  });
  test('output: intersection of grants, replaceable only if both', () => {
    const t = tightenOutput(parseOutput('annotate add replace'), parseOutput('free'));
    assert.deepEqual([grants(t), t.replaceable], [['add', 'annotate', 'replace'], true]);
    const u = tightenOutput(parseOutput('annotate'), parseOutput('free'));
    assert.deepEqual([grants(u), u.replaceable], [['annotate'], false]);
    const v = tightenOutput(parseOutput('auto'), parseOutput('free'));
    assert.deepEqual([grants(v), v.replaceable], [[], true]);
    const w = tightenOutput(parseOutput('exact'), parseOutput('free'));
    assert.deepEqual([grants(w), w.replaceable], [[], false]);
  });
});
