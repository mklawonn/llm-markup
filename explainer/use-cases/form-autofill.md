# Use Case: Secure Form Autofill

## Scenario
A reader is on a checkout page and asks their assistant: "Fill in my shipping address from my profile." The form has City and Zip fields, a newsletter checkbox that the shop does not want set on the reader's behalf, a card number field, and a "Confirm Purchase" button. The labels and the button text must not change.

## The Problem
The assistant must be able to set field values. It must not rewrite labels, must not tick the checkbox, and must not see the card number.

## The Solution
The shop marks the form `fill`, the checkbox `exact`, and the card field's wrapper with a category that a policy file withholds.

```html
<form id="checkout" wam-policy-output="fill">
  <input id="city" name="city" type="text">
  <input id="zip" name="zip" type="text">
  <input id="newsletter" type="checkbox" wam-policy-output="exact">
  <div id="payment" wam-intent-category="payment"><input id="card" type="text"></div>
  <button id="confirm" type="submit">Confirm Purchase</button>
</form>
```

The document names the file in its head, so it is a source (Page-level policy, "The `wam-policy` link type"):

```html
<link rel="wam-policy" href="/wam-policy.json">
```

```json
{ "constraints": { "category-rules": { "payment": { "wam-policy-input": "none" } } } }
```

### Outcome
A conforming user agent does the following.

1. It works out each node's effective policy. `#payment` and `#card` have the category `payment`, so their input policy is `none` and they are withheld (Effective policy, "The algorithm" step 3). The user agent leaves their content out of the model input in every form, including screenshots (What the model may be given).
2. The model proposes setting `#city` and the zip field. `fill` is in the page grants of both, so the operations are permitted (Changes to the author's page, "Fill a form control").
3. The model proposes changing the button text to "Buy Now". The button's page grants are `fill` only, and Replace needs `replace`. The user agent refuses.
4. The model proposes ticking `#newsletter`. Its own value `exact` gives it no page grants, so Fill is not permitted. The user agent refuses.
5. For each change it carries out, the user agent appends `fill` to `wam-provenance-operation` on that control (Provenance marking, "On the author's page"). It shows the reader that the form was changed and lets them restore the original values (Telling the reader what is what, item 3).
6. For each refusal it tells the reader which part of the request it did not follow, and why, and identifies the original document (Derived output, "When an obligation cannot be met", last paragraph). An `operation-refused` report is sent only if the shop gave a `report-to` URL and the reader allowed reports for the origin (Reporting).

Pressing "Confirm Purchase" is outside the specification. Operating a document's controls is not an in-page change (Terminology). Only setting the state of a form control is covered, by `fill`.
