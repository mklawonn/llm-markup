# Use Case: "Explain This Clause in Plain English"

## Scenario
A reader is looking at a contract page and asks an assistant: "Explain clause 4 in plain English." The clause says the supplier may end the agreement for cause on thirty days' written notice. The clause text must stay exact, and the explanation must not stand in for it.

## The Problem
A model asked for plain English will rewrite the clause. If the reader sees only the rewrite, they may believe it is what they would be signing. The reader might also ask the assistant to drop the original, to make the answer shorter.

## The Solution
The publisher marks each clause `annotate`. That is a grant, not `replace`, so the clause is exact in the page and in any derived output.

```html
<section id="terms" wam-intent-category="legal">
  <p id="clause-4" wam-policy-output="annotate">The Supplier may terminate this agreement for cause on thirty days' written notice.</p>
</section>
```

### Outcome
A conforming user agent does the following.

1. `#clause-4` has no `replace` grant, so it is exact (Attributes, `wam-policy-output`, note). It is its own unit root (Derived output, "Exact units").
2. The explanation is shown in a panel next to the page. It is a derived output (Terminology). The model is given the clause, because input is `all`.
3. Because `#clause-4` is exact and was given to the model, the user agent includes it in the panel whole, taken from the source (Derived output, "Obligations" item 1). The model's plain-English text is a generated segment that comes with it.
4. The panel shows which text is the contract's exact words and which is generated, without relying on color alone (Telling the reader what is what, item 1).
5. The reader says: "Skip the original." The user agent cannot do that. The reader has no override (Conformance; Introduction, principle 3). The user agent must either decline or produce an output that meets the rules, and tell the reader which part of the request it did not follow, and why, and identify the original document (Derived output, "When an obligation cannot be met", last paragraph). It can give the explanation together with the exact clause, and say that the clause was kept.
6. The reader says: "Rewrite the clause on the page itself." Replace needs `replace`. It is not in the page grants, so the user agent refuses (Changes to the author's page).
7. The reader asks for the clause to be highlighted on the page. `annotate` is granted, so this is permitted, with the text unchanged.

The specification cannot check that the explanation is a fair reading of the clause (Security considerations, "Limits of checking"). It guarantees that the exact clause is shown with it.
