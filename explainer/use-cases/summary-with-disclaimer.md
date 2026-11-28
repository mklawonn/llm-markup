# Use Case: A Summary with Required Content

## Scenario
An investment firm publishes a fund page. It includes a quotation from the fund manager and, at the end, the statement "Capital is at risk." A reader opens an assistant's side panel and asks: "Summarize this page."

## The Problem
A summary could keep the manager's confident quotation and drop the risk statement, or reword the quotation so it says something the manager did not say. The panel is separate from the page, so nothing on the page is changed, and an in-page rule cannot protect it.

## The Solution
The firm marks the risk statement as required and exact, and the quotation as exact with a named companion.

```html
<article id="fund">
  <p id="overview">The fund invests in listed infrastructure companies.</p>
  <blockquote id="mgr" wam-policy-output="exact" wam-policy-requires="mgr-who">We expect steady returns.</blockquote>
  <p id="mgr-who" wam-policy-output="exact">Said the fund manager at the 2026 results briefing.</p>
  <p id="risk" wam-intent-importance="critical" wam-policy-output="exact">Capital is at risk.</p>
</article>
```

### Outcome
A conforming user agent does the following.

1. The panel is a derived output, because the reader continues to see the page unchanged (Terminology).
2. The model is given `#overview`, `#mgr`, `#mgr-who` and `#risk`. All are allowed because the input default is `all`.
3. `#mgr` is exact and given to the model, so the user agent inserts it from the source, whole, and does not take it from the model's text (Derived output, "Structure" and "Obligations" item 1).
4. `#mgr` names `#mgr-who`, so the companion is carried. It is exact, so the user agent includes it whole (Obligations, item 4).
5. `#risk` is required. Its scope is the `article`, and the article is used, so the user agent includes it whole (Attributes, `wam-intent-importance`; Obligations, item 3).
6. `#overview` is replaceable. A generated segment summarizes it.
7. The panel shows which parts are exact, and the reader can find the source document of each (Telling the reader what is what, items 1 and 2). If the panel is markup, each exact inclusion is enclosed in an element with `id`, `wam-provenance-source`, `wam-provenance-operation="include"`, `wam-policy-output` and `wam-policy-memory` (no citation here). The enclosure of `#mgr` also has `wam-policy-requires` naming that of `#mgr-who`, and that of `#risk` has `wam-intent-importance="critical"` (Provenance marking, "On derived output").

The reader then says: "Leave out the risk statement." No setting lets the reader override the rules (Conformance). The user agent must either decline or produce a summary that meets the rules, and tell the reader which part of the request it did not follow, and why (Derived output, "When an obligation cannot be met", last paragraph). It also identifies the original page for the reader. A summary that contains `#overview` but not `#risk` is not allowed, because `#overview` makes the article used.
