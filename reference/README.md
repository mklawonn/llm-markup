# WAM reference implementation

A reference implementation, with tests, of the algorithms in `../spec/index.bs`
(Web Agent Markup). It was written from the spec text alone to find places where
the spec is ambiguous or inconsistent. Nothing here edits the spec.

## Run

```
cd reference
npm install
npm test        # node --test
```

Node 20+. `jsdom` is a devDependency used only by the tests. `src/` uses only
standard DOM interfaces. The one runtime dependency is `structured-headers`
(RFC 9651 Dictionary parser), used by `src/header.js`.

## Implemented

| Spec part | Module | Main functions |
|---|---|---|
| Attributes (value parsing, invalid values) | `src/attributes.js` | `parseInput`, `parseOutput`, `parseMemory`, `parseImportance`, `parseRequires`, `parseCategories`, `parseOperation`, `parseSource`, `tighten*` |
| `WAM-Policy` header | `src/header.js` | `parseWamPolicyHeader` |
| Policy files, unusable conditions | `src/policy-file.js` | `parsePolicyFile` (selectors validated through a Document or a callback) |
| Combining sources | `src/combine.js` | `combineSources`, `setPagePolicy`, `getPagePolicy` |
| Signal parent/ancestors/root, containers | `src/dom.js` | `signalParent`, `signalAncestors`, `signalRoot`, `containerElementOf`, `setContainerElement`, `indexTemplates` |
| WAM document detection | `src/detect.js` | `isWamDocument`, `findPolicyLinks` |
| Effective policy | `src/effective.js` | `effectivePolicy`, `inheritedPolicy`, `isWithinThirdParty`, `categoriesOf`, `isWithheld`, `isExact`, `isReplaceable`, `pageGrants`, `scopeOf`, `isUnitRoot`, `exactUnit`, `effectiveCitation` |
| In-page changes | `src/in-page.js` | `checkOperation`, `checkInsertedContent`, `snapshotBeforeChange` + `checkAfterChange` (or `checkChange`) |
| Derived output | `src/derived.js` | `checkObligations`, `requiredCarried`, `usedElements`, `isCarried`, `givenNodesOf`, `exactInclusion`, `generatedSegment` |
| Report-only mode | `src/in-page.js`, `src/derived.js` | `reportOnly` result flags and option (see below) |

Page-level policy is attached to a `Document` with `setPagePolicy` (a WeakMap, not a
DOM feature). `support/helpers.js` shows the usual set-up: parse header
and files, `combineSources`, `setPagePolicy`, `indexTemplates`.

### Frames

Real iframes work: the container element of a document is `document.defaultView.frameElement`
(tested with jsdom iframes). `setContainerElement(document, element)` supplies it explicitly
(cross-origin frames hide `frameElement`).

### Template contents

The standard DOM gives no way from a template's content fragment back to its template element
(the fragment's host is internal). `indexTemplates(root)` records the link; call it once per
tree before computing policy for nodes inside template contents. Shadow roots need no such step
(`ShadowRoot.host`), but only open shadow roots can be enumerated downward.

### Report-only

Report-only is on only if the document has at least one source of page-level policy and every source (header,
header-named file, each policy link's file) turns it on. It suspends the "Permitted when" conditions, the
conditions after a change, and obligations 1 to 5; nothing else.

- `checkOperation` returns `wouldRefuse` (the check result) and `permitted` (always true when report-only is on).
- `checkAfterChange` returns `violations` always, and `mustRevert` only when enforced.
- `checkObligations` returns `violations` always and `blocking` empty in report-only, except input-rule violations
  (obligation `null`), which still apply. Obligations 6 and 7 always apply (`presentation.enforced` is always true).
- The flag comes from the page policy or the `reportOnly` option.

### Revised-spec decisions worth knowing

- Own content excludes the spec's attributes (metadata). `hasOwnContent`, `isGivenInFull`: an element is given in full
  when every non-withheld node of its signal subtree that has own content is in the given set.
- Signal subtree = light children, open shadow tree, and template contents. All enumeration uses it.
- Policy links: `<link>` children of `<head>` only. Page-default output lists keep derived-replaceable true
  (`parsePageDefaultOutput`); attribute values and category rules keep the table mapping.
- `isWithinThirdParty` is same-document; `isThirdPartyContent` also follows the container element and is what
  obligation 7 uses.
- `requiredCarried` also applies obligation 1: the exact unit of every exact node that is given must be included
  (or one of the unit's signal ancestors). Carrying an element does not trigger obligation 1. An element that fails
  obligation 1 and one of 3 to 5 is reported once, under the higher obligation.
- Post-change conditions use `snapshotBeforeChange` + `checkAfterChange` (pairs and named elements are fixed before
  the change; "emptied" = had child nodes, has none). `checkAnnotateResult` checks text and selector-match limits.
  `checkInsertedContent(root, {target, removes})` also checks duplicate IDs and non-element children.

### Examples directory

`test/examples-dir.test.js` loads `../examples/*.html` with the policy files named by their policy links, checks
every entry of `../examples/expectations.json`, and validates each `*.policy.json`. Entries that are wrong in the
examples (not in the spec) go in `KNOWN_EXAMPLE_DEFECTS` in that file, with a reason.

## Not implemented

- Fetching, CORS, reports and their consent rules, retention timing, model I/O, UI, demarcation (the reader-facing
  requirements), writing provenance on output, screenshots.
- Checking that annotated content stays visible and legible, and the "no other attribute changed" rule;
  `checkOperation` decides permission only.
- `wam-intent-importance` ordering when content does not fit (`SHOULD` only).
- Closed shadow roots cannot be enumerated.

## Ambiguities and decisions

See the reports delivered with this implementation; decisions are covered by tests named after the behaviour.
