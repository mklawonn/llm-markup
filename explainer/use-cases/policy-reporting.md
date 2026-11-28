# Use Case: Safe Deployment with Report-Only Mode

## Scenario
An online encyclopedia wants its articles to be exact by default. Many pages have interactive widgets, such as a map whose zoom is applied by the assistant through a `style` change. The operations team fears that a strict default will break the widgets for readers who use an assistant.

## The Solution: Report-Only Mode
The team deploys the default in report-only mode, with a reporting address:

```http
WAM-Policy: output=exact, report-only, report-to="https://logs.encyclopedia.example/wam"
```

### Outcome
A reader on a page with a map asks: "Zoom in on the map." A conforming user agent does the following.

1. `#map-widget` takes the page default `exact`. It has no page grants (Page-level policy, "Combining sources"; Effective policy).
2. The model proposes setting `style` on `#map-widget`. That is the Annotate operation and needs `annotate`. Normally the user agent would refuse it (Changes to the author's page).
3. Report-only mode is on, because the header is the document's only source and it turns the mode on. The "Permitted when" check is not enforced, so the user agent carries out the change and treats it as refused for reporting (Reporting, "Report-only mode"). If the team also names a policy file, that file must turn the mode on too.
4. Other requirements still apply. The user agent appends `annotate` to `wam-provenance-operation` on the widget and shows the reader that the page changed (Provenance marking; Telling the reader what is what, item 3).
5. Whether a report is sent depends on the reader. The user agent should ask once whether this origin may receive reports. If the answer is no, or there is none, no report is sent (Reporting, "Reader consent"). The zoom happens either way.
6. If the reader agreed, the user agent POSTs a JSON report without credentials, for example `{"document": "https://encyclopedia.example/wiki/Rhine", "event": "operation-refused", "rule": "wam-policy-output", "element": "map-widget", "report-only": true}`. It holds no page content, request text or reader identity (Reporting, "Reports").

In report-only mode a derived output that breaks obligations 1 to 5 is also reported, as `obligation-unmet`.

### Going live
Reports from consenting readers show the team which widgets need a grant. Reader consent means the reports are a sample, not a full count. A category rule can set `wam-policy-output`, but it only tightens, so it cannot grant anything. The team edits the widget markup:

```html
<div id="map-widget" wam-policy-output="annotate">...</div>
```

Once reports stop, the team removes `report-only` from the header and the rules are enforced.
