# Use Case: Verbatim Quotes via Categories

## Scenario
A historical archive publishes speech transcripts. Readers can ask an assistant to translate, simplify or analyze them. The speech text itself must stay verbatim. The archive's content system is old and marks whole transcripts `wam-policy-output="free"`, and the curators cannot easily change that.

## The Problem
With `free` on the transcript, a request such as "rewrite this page in modern English" could rewrite the speech.

## The Solution
The archive labels the content with `wam-intent-category` and caps the speech label in a policy file. Category rules can only tighten (Effective policy, "The algorithm" step 3).

```html
<div id="transcript" wam-policy-output="free">
  <p id="speech" wam-intent-category="historical-quote">Four score and seven years ago ...</p>
  <p id="commentary" wam-intent-category="commentary">Lincoln refers here to ...</p>
</div>
```

The document names the file in its head, so it is a source (Page-level policy, "The `wam-policy` link type"):

```html
<link rel="wam-policy" href="/wam-policy.json">
```

```json
{ "constraints": { "category-rules": { "historical-quote": { "wam-policy-output": "exact" } } } }
```

Labels outside the standard set are allowed (Attributes, `wam-intent-category`).

### Outcome
The reader asks: "Rewrite this page in modern English." A conforming user agent does the following.

1. `#commentary` inherits `free`. It has all five page grants and is replaceable.
2. `#speech` inherits `free`. The category rule tightens it: no page grants, and exact (Effective policy, "The algorithm"). It is also a unit root, because its category has a rule that gives an output value (Derived output, "Exact units").
3. The model proposes rewriting the commentary. `replace` is in its page grants, so this is permitted (Changes to the author's page).
4. The model proposes replacing the whole transcript. `#transcript` has `replace`, but a descendant whose page grants lack `replace` must remain, unchanged and in order. `#speech` stays (Changes to the author's page, Replace).
5. The user agent appends `replace` to `wam-provenance-operation` on the changed element, marks inserted children `generate`, shows that the page was changed, and lets the reader restore it (Provenance marking; Telling the reader what is what, item 3).

The page shows modern commentary around the original speech. If the reader asks for a translation panel instead, `#speech` is exact. The user agent includes it whole, in the original wording, and the translation is a generated segment next to it (Derived output, "Obligations" item 1).

If the archive wants commentary to be changeable only by marking, it marks the commentary `replace` itself. A category rule cannot grant that.
