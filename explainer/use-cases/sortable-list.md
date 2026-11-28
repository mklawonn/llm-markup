# Use Case: Reordering a List of Search Results

## Scenario
A job site lists open positions by date. A reader asks the assistant to sort them by salary. Each entry also shows a recruiter's email address that the site does not want passed to a model.

## The Problem
A model asked to sort might also rewrite entries, and could change a salary figure while doing so. A site that locks the list completely would stop the reader from reordering it at all.

## The Solution
The site marks the list `reorder`. A policy file withholds the email addresses.

```html
<ul id="jobs" wam-policy-output="reorder">
  <li id="j1">Engineer, 90,000 <span class="recruiter-email">recruiter1@example.com</span></li>
  <li id="j2">Designer, 95,000 <span class="recruiter-email">recruiter2@example.com</span></li>
</ul>
```

The document names the file in its head, so it is a source (Page-level policy, "The `wam-policy` link type"):

```html
<link rel="wam-policy" href="/wam-policy.json">
```

```json
{ "constraints": { "block-selectors": [".recruiter-email"] } }
```

### Outcome
The reader asks: "Sort these jobs by highest salary first." A conforming user agent does the following.

1. The email spans match `block-selectors`, so they are withheld. The user agent leaves their content out of the model input, including any screenshot (What the model may be given).
2. `#jobs` has the page grant `reorder`. Its items inherit that value, and none has `replace`, so they are exact (Attributes, `wam-policy-output`; Effective policy).
3. The model proposes the order `j2`, `j1`. The Reorder operation needs `reorder` in the page grants of `#jobs`, and it is there. No child is added, removed or changed, so the operation is permitted (Changes to the author's page).
4. The model also proposes changing "90,000" to "95,000". Replace needs `replace` in the page grants of the item. It is not there, so the user agent refuses and tells the reader that part was not done.
5. After the change, every required element and every named companion must still be in the document. This list has none, so the check passes.
6. The user agent appends `reorder` to `wam-provenance-operation` on `#jobs`. It shows the reader that the page was changed and lets them restore the date order (Provenance marking, "On the author's page"; Telling the reader what is what, item 3).

The same markup affects summaries. Without `replace`, the list is exact in a derived output too, and its exact unit is `#jobs` as a whole (Derived output, "Exact units"). If the list was given to the model, the summary must include it whole (Obligations, item 1), leaving out the withheld spans and indicating that something was left out (Derived output, "Structure"). It cannot include a reworded entry.
