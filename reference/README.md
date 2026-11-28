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

- `checkOperation` returns `wouldRefuse` (the check result) and `permitted` (always true when report-only is on).
- `checkAfterChange` returns `violations` always, and `mustRevert` only when enforced.
- `checkObligations` returns `violations` always, `blocking` empty in report-only (except input-rule violations, which still apply), and `presentation.enforced`.
- The flag comes from the page policy (`report-only` in a header or file) or the `reportOnly` option.

### Output shape of `checkObligations`

`violations` entries: `{obligation: 1..5 | null, kind, element, ...}`. `kind` is `not-included` (1), `cut` (2),
`not-carried` (3, 4, 5), `cannot-be-met` (any; the obligation names a withheld element, an unknown ID or an
unusable exact unit), `withheld-*` (obligation null: the input rule). `presentation` lists what obligations
6 and 7 require the output to present (`citations`, `thirdParty`); presentation cannot be checked.

## Not implemented

- Fetching, CORS, reports and their consent rules, retention timing, model I/O, UI, demarcation (the reader-facing
  requirements), writing provenance on output, screenshots.
- Checking the results of Annotate (text unchanged, visible and legible) and the "no other attribute changed" rule;
  `checkOperation` decides permission only.
- `wam-intent-importance` ordering when content does not fit (`SHOULD` only).
- Closed shadow roots cannot be enumerated.

## Ambiguities and decisions

See the report delivered with this implementation. Each decision is also marked where it is made in
`src/` and covered by tests named after the behaviour.
