# Use Case: News Provenance and Contextual Integrity

## Scenario
Alice reads an article about a council audit and asks her assistant: "Summarize the accusations made against the mayor." The article quotes the opposition leader: "The funds were misappropriated." The next sentence says the claim came without evidence. A second quotation, from the finance director, has the same need. The article ends with a one-line disclaimer that no finding of wrongdoing has been made.

## The Problem
A summary could lift the quotation, drop its attribution and present an accusation as fact. It could also leave out the disclaimer.

## The Solution
The publisher marks the quotation `exact` and names its attribution with `wam-policy-requires`. It marks the disclaimer `critical`. For the second quotation it uses a `dependencies` constraint in a policy file.

```html
<article id="story">
  <p id="report">Auditors began reviewing the accounts in March.</p>
  <blockquote id="q1" wam-policy-output="exact" wam-policy-requires="q1-who">The funds were misappropriated.</blockquote>
  <p id="q1-who" wam-policy-output="exact">So claimed the opposition leader, who provided no evidence.</p>
  <blockquote id="q2" wam-policy-output="exact">Every invoice was approved in the usual way.</blockquote>
  <p id="q2-who" wam-policy-output="exact">The finance director said this in a statement.</p>
  <p id="disclaimer" wam-intent-importance="critical" wam-policy-output="exact">No finding of wrongdoing has been made.</p>
</article>
```

The document names the file in its head, so it is a source (Page-level policy, "The `wam-policy` link type"):

```html
<link rel="wam-policy" href="/wam-policy.json">
```

```json
{ "constraints": { "dependencies": [ { "trigger": "#q2", "requires": "#q2-who" } ] } }
```

### Outcome
A conforming user agent does the following.

1. The summary goes in a panel, so it is a derived output (Terminology). The model gets `#report`, `#q1`, `#q1-who` and the disclaimer.
2. The model's summary refers to `#q1`. It is exact and was given to the model, so the user agent inserts it from the source, word for word (Derived output, "Obligations" item 1).
3. `#q1` is used and names `#q1-who`, so the user agent carries `#q1-who`. It is exact, so it is included whole (item 4). The same happens for `#q2` and `#q2-who` through the `dependencies` constraint, because both are in the same scope (item 5).
4. The disclaimer is required, and its scope, the `article`, is used, so it is included whole (item 3).
5. `#report` is replaceable, so a generated segment can summarize it.
6. The panel shows which text is exact and where it came from (Telling the reader what is what, items 1 and 2).

If the model was not given a quotation, that quotation's obligations do not arise, because a user agent may avoid an obligation by not giving the model the triggering content (Obligations, note). The disclaimer is still carried whenever the article is used (item 3). If `#q1-who` were withheld, the user agent would leave `#q1` out or decline, and tell the reader, identifying the original document (Derived output, "When an obligation cannot be met").
