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

1. The map widget `#map-widget` takes the page default `exact`. It has no page grants (Combining sources; Effective policy).
2. The model proposes setting `style` on `#map-widget`. That is the Annotate operation and needs `annotate`. Normally the user agent would refuse it (Changes to the author's page).
3. Report-only mode is on, so the permission check is not enforced. The user agent carries out the change and treats it as refused for reporting (Reporting, "Report-only mode"). The reader gets the zoom.
4. The requirements that still apply are unaffected. The user agent appends `annotate` to `wam-provenance-operation` on the widget and shows the reader that the page changed (Provenance marking; Telling the reader what is what).
5. Report-only mode does not depend on the reader. A report depends on the reader's consent. The user agent asked the reader once whether this site may receive reports. If the answer is no, or the reader has not answered, no report is sent (Reporting, "Reader consent"). The zoom happens either way.
6. If the reader has agreed, the user agent sends a JSON report by HTTP POST, without credentials. It holds the document URL, the kind of event, the attribute involved (`wam-policy-output`), the element (`#map-widget`) and the fact that report-only mode was on. It holds no page content, no request text and nothing that identifies the reader (Reporting, "Reports").

### Going live
Reports from consenting readers show the team which widgets need a grant. Reader consent means the reports are a sample, not a full count. Rules about grants cannot be set by a category rule, so the team edits the widget markup:

```html
<div id="map-widget" wam-policy-output="annotate">...</div>
```

Once reports stop, the team removes `report-only` from the header and the rules are enforced.
