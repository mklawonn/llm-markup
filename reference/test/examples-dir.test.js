// Loads every HTML file in ../examples (with the policy files its policy links name) and checks
// every entry of ../examples/expectations.json. Also validates each *.policy.json.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import {
  indexTemplates, parsePolicyFile, combineSources, setPagePolicy, findPolicyLinks,
  requiredCarried, givenNodesOf, isWithheld, isExact, isReplaceable, pageGrants, isRequired, isWithinThirdParty, exactUnit,
} from '../src/index.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../examples');
const expectations = JSON.parse(fs.readFileSync(path.join(dir, 'expectations.json'), 'utf8'));
const htmlFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();
const policyFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.policy.json')).sort();

/**
 * Entries of expectations.json that disagree with the spec (the examples file is wrong, not the
 * implementation). Format: "file#id.key". Each needs a reason. Empty when the examples agree.
 */
export const KNOWN_EXAMPLE_DEFECTS = [
  // { entry: 'file.html#id.key', reason: '...' },
];
const known = new Map(KNOWN_EXAMPLE_DEFECTS.map((d) => [d.entry, d.reason]));

function loadExample(file) {
  const dom = new JSDOM(fs.readFileSync(path.join(dir, file), 'utf8'), { url: `https://example.test/${file}` });
  const doc = dom.window.document;
  indexTemplates(doc);
  const sources = findPolicyLinks(doc).map((l) => parsePolicyFile(
    fs.readFileSync(path.join(dir, l.getAttribute('href')), 'utf8'), { document: doc }));
  setPagePolicy(doc, combineSources(sources, { hasHeader: false }));
  return doc;
}

function observed(doc, el) {
  const withheld = isWithheld(el);
  const o = {
    withheld,
    pageGrants: [...pageGrants(el)].sort(),
    required: isRequired(el),
    withinThirdParty: isWithinThirdParty(el),
    exactUnit: null,
  };
  if (!withheld) {
    o.derived = isExact(el) ? 'exact' : isReplaceable(el) ? 'replaceable' : null;
    if (isExact(el)) o.exactUnit = exactUnit(el)?.id || null;
  }
  return o;
}

describe('examples directory: expectations.json', () => {
  test('every html file has expectations and every expectation file exists', () => {
    assert.deepEqual(Object.keys(expectations).sort(), htmlFiles);
  });
  for (const file of htmlFiles) {
    describe(file, () => {
      const doc = loadExample(file);
      for (const [id, expected] of Object.entries(expectations[file] ?? {})) {
        for (const [key, want] of Object.entries(expected)) {
          const name = `${file}#${id}.${key}`;
          test(name, (t) => {
            const el = doc.getElementById(id);
            assert.ok(el, `no element #${id}`);
            const got = observed(doc, el)[key];
            if (known.has(name)) {
              t.diagnostic(`known example defect: ${known.get(name)}`);
              assert.notDeepEqual(got, want, 'listed as a known defect but the example now agrees');
              return;
            }
            assert.deepEqual(got, want);
          });
        }
      }
    });
  }
});

describe('examples directory: policy files', () => {
  assert.ok(policyFiles.length > 0);
  for (const f of policyFiles) {
    test(`${f} is usable`, () => {
      const doc = new JSDOM('<p></p>').window.document;
      const src = parsePolicyFile(fs.readFileSync(path.join(dir, f), 'utf8'), { document: doc });
      assert.equal(src.usable, true, src.unusableReason);
    });
  }
  test('every policy file is named by a policy link in some html file', () => {
    const named = new Set(htmlFiles.flatMap((f) => findPolicyLinks(loadExample(f)).map((l) => l.getAttribute('href'))));
    for (const f of policyFiles) assert.ok(named.has(f), f);
  });
});

describe('examples directory: obligations on the examples', () => {
  test('news-article: quoting q2 pulls in q2-who (dependencies), q1 pulls in q1-who (requires), disclaimer is required', () => {
    const doc = loadExample('news-article.html');
    const g = (...ids) => givenNodesOf(ids.map((i) => doc.getElementById(i)));
    const keys = (r) => [...r.elements.keys()].map((e) => e.id).sort();
    assert.deepEqual(keys(requiredCarried(doc, g('q2'))), ['disclaimer', 'q2', 'q2-who']);
    assert.deepEqual(keys(requiredCarried(doc, g('q1'))), ['disclaimer', 'q1', 'q1-who']);
    assert.deepEqual(keys(requiredCarried(doc, g('report'))), ['disclaimer']);
  });
});
