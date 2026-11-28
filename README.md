# Web Agent Markup (WAM)

> **Status:** early proposal. Names and rules may change. The repository includes a reference implementation of the spec's algorithms with tests. No user agent implements it.

Web Agent Markup is a transformation contract embedded in HTML. When a language model presents a page's content to a reader, by changing the page or by producing a summary, an answer or speech, the author's markup says what the model may be given, what may be changed, and what must be carried through exactly or always included. A conforming user agent applies those rules itself, so the author and the reader can rely on them wherever the content appears.

```html
<blockquote id="q1" wam-policy-output="exact" wam-policy-requires="q1-who">
  The funds were misappropriated.
</blockquote>
<p id="q1-who" wam-policy-output="exact">
  So claimed the opposition leader, who provided no evidence.
</p>

<p wam-intent-importance="critical" wam-policy-output="exact">
  No finding of wrongdoing has been made.
</p>

<aside wam-policy-input="none">Editor's note, not for publication.</aside>
```

In any summary of this page, the disclaimer appears word for word. If the summary draws on the quotation, the quotation appears exactly as written and with its attribution. The editor's note is never given to the model, and the reader can tell the author's words from generated ones.

## The attributes

| Attribute | Purpose |
|---|---|
| `wam-policy-input` | Whether a model may be given the content: `all` or `none`. |
| `wam-policy-output` | What may be changed: `auto`, `exact`, `free`, or grants from `annotate`, `reorder`, `add`, `fill`, `replace`. |
| `wam-policy-memory` | How long content may be kept for reuse: `none`, `session`, `user`. |
| `wam-policy-requires` | Other elements that must accompany this one wherever it is used. |
| `wam-intent-importance` | `critical` makes content required. Other values set priority. |
| `wam-intent-category` | What kind of content this is, such as `quote` or `disclaimer`. |
| `wam-intent-description` | The author's description of the content, for the model. |
| `wam-provenance-source` | Marks content that comes from someone other than the author. |
| `wam-provenance-citation` | An attribution that travels with the content. |
| `wam-provenance-operation` | A record of what user agents did to the content. |

Page-wide rules go in the `WAM-Policy` response header and in a linked JSON policy file.

The standard is cooperative, like `robots.txt`, and it trusts the author. It is not access control.

## Repository

- [spec/index.bs](./spec/index.bs): the specification. It is normative.
- [explainer/index.md](./explainer/index.md): the problem, the design and the reasons for each decision.
- [explainer/use-cases/](./explainer/use-cases/): worked scenarios.
- [explainer/security-privacy.md](./explainer/security-privacy.md): answers to the W3C security and privacy questionnaire.
- [examples/](./examples/): example documents and policy files, with the results the spec's algorithms give for them.
- [schemas/json-schema/policy.json](./schemas/json-schema/policy.json): JSON Schema for policy files.
- [reference/](./reference/): a reference implementation of the spec's algorithms, with tests.

## Building and testing

The spec is written for [Bikeshed](https://speced.github.io/bikeshed/).

```sh
pip install bikeshed
bikeshed update
bikeshed spec spec/index.bs index.html
```

The reference implementation needs Node.js 20 or later.

```sh
cd reference
npm install
npm test
```

## History

The first draft, from February 2026, is at commit `e1a0cb2`. This version is rebuilt from it. The explainer lists what changed.

The tutorial website in the `llm-markup-site` repository does not yet describe this version.

## License

This work is licensed under the [Community Specification License 1.0](./LICENSE).
