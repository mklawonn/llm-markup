import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseWamPolicyHeader } from '../src/index.js';
import { grants } from '../support/helpers.js';

const H = (v) => parseWamPolicyHeader(v, 'https://example.com/dir/page');
const out = (src) => src.defaults['wam-policy-output'];

describe('WAM-Policy header', () => {
  test('tokens for input, output, memory', () => {
    const h = H('input=all, output=free, memory=user');
    assert.equal(h.defaults['wam-policy-input'], 'all');
    assert.deepEqual(grants(out(h)).length, 5);
    assert.equal(h.defaults['wam-policy-memory'], 'user');
  });
  test('unparseable field: none / exact / none and nothing else', () => {
    const h = H('output=(annotate add, report-only, policy="/p.json"');
    assert.equal(h.parsed, false);
    assert.deepEqual(h.defaults['wam-policy-input'], 'none');
    assert.deepEqual([grants(out(h)), out(h).replaceable], [[], false]);
    assert.equal(h.defaults['wam-policy-memory'], 'none');
    assert.equal(h.policyUrl, null);
    assert.equal(h.reportOnly, false);
    assert.deepEqual(h.reportTo, []);
  });
  test('wrong type for input/output/memory is a value that is not allowed', () => {
    assert.equal(H('input="all"').defaults['wam-policy-input'], 'none');   // String
    assert.equal(H('input').defaults['wam-policy-input'], 'none');         // Boolean
    assert.equal(H('input=1').defaults['wam-policy-input'], 'none');       // Integer
    assert.equal(H('input=(all)').defaults['wam-policy-input'], 'none');   // Inner List
    assert.equal(H('memory="session"').defaults['wam-policy-memory'], 'none');
    assert.equal(H('memory=(session)').defaults['wam-policy-memory'], 'none');
    assert.deepEqual([grants(out(H('output="free"'))), out(H('output="free"')).replaceable], [[], false]);
    assert.equal(out(H('output=1')).replaceable, false);
    assert.equal(out(H('output')).replaceable, false);
  });
  test('uppercase tokens are not allowed (compared case-sensitively)', () => {
    assert.equal(H('input=ALL').defaults['wam-policy-input'], 'none');
    assert.equal(H('input=All').defaults['wam-policy-input'], 'none');
    assert.equal(H('memory=User').defaults['wam-policy-memory'], 'none');
    assert.deepEqual([grants(out(H('output=Free'))), out(H('output=Free')).replaceable], [[], false]);
    assert.deepEqual(grants(out(H('output=(annotate Add)'))), []);
    assert.equal(out(H('output=(annotate Add)')).replaceable, false);
  });
  test('tokens that are not defined values are not allowed', () => {
    assert.equal(H('input=maybe').defaults['wam-policy-input'], 'none');
    assert.equal(out(H('output=wild')).replaceable, false);
  });
  test('output inner list is read as a list of grants', () => {
    // as a page default a list of grants leaves derived-replaceable true; only `exact` makes it exact
    const o = out(H('output=(annotate add)'));
    assert.deepEqual([grants(o), o.replaceable], [['add', 'annotate'], true]);
    const r = out(H('output=(reorder replace)'));
    assert.deepEqual([grants(r), r.replaceable], [['reorder', 'replace'], true]);
  });
  test('output inner list: empty list, keyword inside list with others, strings inside', () => {
    assert.equal(out(H('output=()')).replaceable, false);                  // empty => exact
    assert.equal(grants(out(H('output=(free annotate)'))).length, 0);       // combining => exact
    assert.equal(grants(out(H('output=(free free)'))).length, 5);           // repeated token counts once
    assert.equal(out(H('output=(annotate "add")')).replaceable, false);     // non-Token item: not allowed => exact
    assert.equal(grants(out(H('output=(annotate "add")'))).length, 0);
    assert.equal(out(H('output=(annotate 1)')).replaceable, false);
  });
  test('inner list items are joined with spaces and read as the attribute value would be', () => {
    assert.equal(out(H('output=(auto)')).replaceable, true);
    assert.equal(grants(out(H('output=(free)'))).length, 5);
  });
  test('parameters and unknown keys are ignored', () => {
    const h = H('input=all;x=1, output=(annotate;y);z, memory=session;q, mystery=1, other="x"');
    assert.equal(h.defaults['wam-policy-input'], 'all');
    assert.deepEqual(grants(out(h)), ['annotate']);
    assert.equal(h.defaults['wam-policy-memory'], 'session');
    assert.equal(h.reportOnly, false);
  });
  test('policy: String resolved against the document URL; wrong type ignored', () => {
    assert.equal(H('policy="/wam.json"').policyUrl, 'https://example.com/wam.json');
    assert.equal(H('policy="wam.json"').policyUrl, 'https://example.com/dir/wam.json');
    assert.equal(H('policy=wam').policyUrl, null);        // Token
    assert.equal(H('policy=1').policyUrl, null);
    assert.equal(H('policy=(a)').policyUrl, null);
  });
  test('report-to String and report-only Boolean; wrong types ignored (key ignored, not an error)', () => {
    assert.deepEqual(H('report-to="https://r.example/x"').reportTo, ['https://r.example/x']);
    assert.deepEqual(H('report-to=x').reportTo, []);
    assert.equal(H('report-only').reportOnly, true);
    assert.equal(H('report-only=?1').reportOnly, true);
    assert.equal(H('report-only=?0').reportOnly, false);
    assert.equal(H('report-only=1').reportOnly, false);
    assert.equal(H('report-only="true"').reportOnly, false);
    // an ignored wrong-typed key does not disturb the others
    assert.equal(H('report-only=1, input=all').defaults['wam-policy-input'], 'all');
  });
  test('absent keys give no value', () => {
    const h = H('memory=session');
    assert.deepEqual(Object.keys(h.defaults), ['wam-policy-memory']);
  });
  test('repeated key: last value wins (RFC 9651); several field lines are joined', () => {
    assert.equal(H('input=all, input=none').defaults['wam-policy-input'], 'none');
    assert.equal(H(['input=all', 'memory=user']).defaults['wam-policy-memory'], 'user');
  });
});
