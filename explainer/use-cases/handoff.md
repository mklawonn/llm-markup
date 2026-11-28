# Use Case: Handing Output to Other Software

## Scenario
A reader asks an assistant to compile a short briefing from a news page and send it to a note-taking application as HTML. Later, a different assistant in that application is asked to summarize the briefing.

## The Problem
Once text is pasted into another application it looks like any other text. The exact quotation can be paraphrased in the next summary, its attribution can be lost, and the reader can no longer tell the author's words from the first assistant's.

## The Solution
The output is markup, so the first user agent marks it. An output marked this way is itself a WAM document (Provenance marking, note). The page has a quotation `#q1` that names its attribution `#q1-who`, both exact.

```html
<div id="i1" wam-provenance-source="https://example.org/audit#q1"
     wam-provenance-operation="include" wam-policy-output="exact"
     wam-policy-memory="none" wam-policy-requires="i2">
  The funds were misappropriated.
</div>
<div id="i2" wam-provenance-source="https://example.org/audit#q1-who"
     wam-provenance-operation="include" wam-policy-output="exact" wam-policy-memory="none">
  So claimed the opposition leader, who provided no evidence.
</div>
<p wam-provenance-source="https://example.org/audit" wam-provenance-operation="generate">
  The article reports a claim about missing funds.
</p>
```

### Outcome
A conforming user agent does the following.

1. It builds the briefing as a derived output of exact inclusions and generated segments (Derived output, "Structure"). `#q1` is carried together with `#q1-who` (Obligations, item 4).
2. It encloses each exact inclusion in an element. The element has a unique `id`, `wam-provenance-source` (URL, with a fragment where the element has an ID), the effective citation if any, `wam-provenance-operation` ending in `include`, and `wam-policy-output` and `wam-policy-memory` that represent the element's effective policy (Provenance marking, "On derived output").
3. The enclosure of `#q1` has `wam-policy-requires` naming the enclosure of `#q1-who`. Obligation 4 caused the companion to be carried.
4. It encloses the generated sentence in an element with `generate` and, because it represents elements from one document, `wam-provenance-source`.
5. The output goes to another application in a format that can carry markup, so it must carry this marking (Telling the reader what is what, item 4).
6. The receiving user agent finds attributes from the specification, so the note is a WAM document (Terminology). Each quotation enclosure is exact. When the second assistant summarizes, it can include the quotation only whole, taken from the note, and `#q1`'s companion travels with it (Derived output, "Obligations" items 1 and 4).
7. The enclosures carry `wam-provenance-source`, so everything inside is third-party content. The second assistant identifies it as not written by the note's author (Obligations, item 7).
8. Kept content stays with its policy (Retention).

If the format cannot carry markup, the user agent carries the same information by whatever means the format provides (Provenance marking). Plain text keeps nothing otherwise.
