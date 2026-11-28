# Use Case: Attribution that Travels with Quotation

## Scenario
A magazine publishes an essay that quotes a researcher and reproduces a table from a report. The magazine wants anyone who reproduces either, in any assistant answer, to show who wrote it.

## The Problem
An assistant that quotes the table in an answer can present the numbers without saying where they came from. When the answer draws on several pages, the reader cannot tell whose words belong to which source.

## The Solution
The magazine marks the quotation and the table `exact` and gives each a `wam-provenance-citation`. It can also put a citation on a container, and everything inside takes it.

```html
<section id="essay" wam-provenance-citation="Staff writer, 2026">
  <blockquote id="quote" wam-policy-output="exact" wam-provenance-citation="Dr. Jane Doe, 2024">
    Rates fell for three years in a row.
  </blockquote>
  <table id="figures" wam-policy-output="exact" wam-provenance-citation="National Statistics Report 2025">...</table>
</section>
```

### Outcome
A reader asks a general assistant: "What do sources say about interest rates?" The assistant uses this page and another. A conforming user agent does the following.

1. It determines the effective citation of each element. This is the value on the element, or on the nearest ancestor that has one (Attributes, `wam-provenance-citation`). `#quote` gets "Dr. Jane Doe, 2024". An element in the essay with no citation of its own would get "Staff writer, 2026".
2. `#quote` is exact and given to the model, so the user agent inserts it from the source, whole (Derived output, "Obligations" item 1).
3. The citation travels with each exact inclusion. The answer presents "Dr. Jane Doe, 2024" with the quotation and the report citation with the table (item 6).
4. The answer also tells the reader which document each exact inclusion came from (Telling the reader what is what, item 2). In an answer that draws on two pages, each inclusion names its own page.
5. If the answer is markup, each inclusion is enclosed in an element with a unique `id`, `wam-provenance-source` (the page URL with the fragment `#quote`), `wam-provenance-citation` with the same text, `wam-provenance-operation="include"`, and `wam-policy-output` and `wam-policy-memory` for its effective policy. `#quote` is not required, so there is no `wam-intent-importance` (Provenance marking, "On derived output").
6. The model's own sentences are generated segments. The specification asks for a citation only on exact inclusions, so a generated segment that paraphrases the essay needs none. Its enclosing element carries `wam-provenance-operation="generate"`, and `wam-provenance-source` where all the elements it represents are in one document.

The citation is a string written by the author. The user agent does not check it. A citation does not change what a model may be given or what may be changed.
