# Use Case: Handing Output to Other Software

## Scenario
A reader asks an assistant to compile a short briefing from two pages and send it to a note-taking application as HTML. Later, a different assistant in that application is asked to summarize the briefing.

## The Problem
Once text is pasted into another application it looks like any other text. The exact quotation can be paraphrased in the next summary, its attribution can be lost, and the reader can no longer tell the author's words from the first assistant's.

## The Solution
The output is markup, so the first user agent marks it. An output marked this way is itself a WAM document (Provenance marking, note).

```html
<div wam-provenance-source="https://example.org/audit#q1"
     wam-provenance-operation="include"
     wam-policy-output="exact" wam-policy-memory="none">
  The funds were misappropriated.
</div>
<p wam-provenance-source="https://example.org/audit" wam-provenance-operation="generate">
  The article reports a claim about missing funds.
</p>
```

### Outcome
A conforming user agent does the following.

1. It builds the briefing as a derived output, with exact inclusions and generated segments (Derived output, "Structure").
2. Each exact inclusion gets `wam-provenance-source` (URL with a fragment where the element has an ID), the effective citation if any, `wam-provenance-operation` with `include`, and `wam-policy-output` and `wam-policy-memory` that represent its effective policy (Provenance marking, "On derived output").
3. Each generated segment gets `wam-provenance-operation` with `generate`, and `wam-provenance-source` where it represents source elements.
4. The output goes to another application in a format that can carry markup, so it must carry this marking (Telling the reader what is what, item 4).
5. The receiving user agent finds attributes from the specification in the note, so the note is a WAM document (Terminology). The quotation's wrapper is exact. When the second assistant summarizes, the quotation can only be included whole (Derived output, "Obligations" item 1).
6. Both pieces are marked as coming from another source (the `wam-provenance-source` attribute), so the second assistant identifies them as not written by the note's author (Obligations, item 7).
7. `wam-policy-memory` carries the first page's retention limit, and kept content is kept with its policy (Retention).

Gaps remain. The specification says a user agent SHOULD preserve the relationship between a quotation and its named companions, and does not say how. Copy as plain text keeps nothing unless the format has some way to carry it (Provenance marking).
