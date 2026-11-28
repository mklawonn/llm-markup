# Use Case: Highlighting Legal Text without Alteration

## Scenario
A legal database publishes contract clauses. Lawyers want key phrases highlighted and notes attached, but the clause text must not change by a single character.

## The Problem
With no marking, a model asked to highlight a phrase might also tidy the sentence around it. With no way to add wrappers, it cannot highlight at all. The database also wants a reader who asks for a summary to get the clauses word for word.

## The Solution
The database marks the contract section `annotate` and gives it the category `legal`. A policy file caps everything in that category at `annotate`, so a template that marks a clause `free` cannot loosen it.

```html
<section id="terms" wam-intent-category="legal" wam-policy-output="annotate">
  <p id="clause-1">The Supplier may terminate this agreement for cause ...</p>
  <p id="clause-3" wam-policy-output="free">Disputes are governed by ...</p>
</section>
```

The document names the file in its head, so it is a source (Page-level policy, "The `wam-policy` link type"):

```html
<link rel="wam-policy" href="/wam-policy.json">
```

```json
{ "constraints": { "category-rules": { "legal": { "wam-policy-output": "annotate" } } } }
```

### Outcome
The reader asks: "Highlight every mention of 'force majeure' in yellow." A conforming user agent does the following.

1. It works out the policy of each clause. `#clause-1` inherits `annotate`. `#clause-3` says `free`, which is tightened by the category rule to `annotate` (Effective policy, "The algorithm" and the category rule example). Both have the page grant `annotate` and are exact.
2. The model proposes wrapping the phrase in `<mark style="background: yellow">`. `annotate` is in the page grants of the clause and of every element touched, and the concatenated text is unchanged, so the operation is permitted (Changes to the author's page, "Annotate").
3. The model proposes correcting "teh" to "the". That changes text and needs `replace`. The user agent refuses and tells the reader.
4. For each carried-out change it appends `annotate` to `wam-provenance-operation` on the element (Provenance marking, "On the author's page") and shows that the page was changed, with the original restorable (Telling the reader what is what, item 3).

Later the reader asks for a summary of the contract.

5. The clauses are exact, because their grants do not include `replace` (Attributes, `wam-policy-output`, note). The user agent includes each exact unit whole, taken from the source, not from the model's output (Derived output, "Structure" and "Obligations" item 1). Here the exact unit is `#terms` as a whole, and `#clause-3` on its own. To make each clause separately quotable, mark each clause (Exact units).
