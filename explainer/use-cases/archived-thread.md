# Use Case: The Archived Thread

## Scenario
A forum lets readers fix typos in their own comments. Each comment is marked `wam-intent-category="user-content"`. When a thread is locked, the forum marks the whole thread `wam-intent-category="archived"`. Rewriting a comment in an archived thread must not be possible.

## The Problem
Two rules point in different directions. The comment's author may change it, and the archive must stay as it was. Something has to decide which wins, and a reader's request must not change the answer.

## The Solution
Permission to change a comment comes from the markup. Category rules in a policy file can only make policy more restrictive (Effective policy, "Tightening" and "The algorithm", step 3). So the forum marks a comment `replace` when the signed-in reader wrote it. That check belongs to the forum. The specification has no notion of who owns a comment. The policy file caps archived content:

The document names the file in its head, so it is a source (Page-level policy, "The `wam-policy` link type"):

```html
<link rel="wam-policy" href="/wam-policy.json">
```

```json
{ "constraints": { "category-rules": { "archived": { "wam-policy-output": "exact" } } } }
```

```html
<section wam-intent-category="archived">
  <div id="c42" wam-intent-category="user-content" wam-policy-output="replace">This is my opnion.</div>
</section>
```

### Outcome
The reader asks: "Fix the typo in my last comment." A conforming user agent does the following.

1. It reads the comment's own value, `replace`: page grants `replace`, replaceable (Attributes, `wam-policy-output`).
2. The categories of `#c42` include `archived`, taken from its ancestor (Attributes, `wam-intent-category`). The category rule applies `exact`, and the result is tightened: no page grants, and exact (Effective policy, "The algorithm").
3. The model proposes replacing the text of `#c42`. Before carrying it out, the user agent checks that `replace` is in the page grants of `#c42` (Changes to the author's page). It is not, so it refuses the change.
4. It tells the reader which part of the request it did not follow and why, and identifies the original document so the reader can consult it (Derived output, "When an obligation cannot be met", last paragraph). The reader has no setting that overrides this (Conformance).
5. If the author gave a `report-to` URL and the reader has allowed reports for this origin, it sends an `operation-refused` report with no comment text (Reporting, "Reports").

In an unarchived thread, step 2 changes nothing. The user agent makes the edit, appends `replace` to `wam-provenance-operation` on the comment, and marks any inserted child `generate` (Provenance marking, "On the author's page"), and lets the reader see that the comment changed and restore the original (Telling the reader what is what, item 3).
