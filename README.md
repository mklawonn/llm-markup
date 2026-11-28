# Web Agent Markup (WAM)

> **Status:** early proposal. No implementation and no tests exist yet. Names and rules may change.

Web Agent Markup lets a page author tell AI assistants how the author would like parts of a page treated. It defines five HTML attributes and one HTTP response header, and it defines what software that connects a model to a page has to do with them.

```html
<article wam-rewrite="no">            <!-- show this text as written -->
<section wam-untrusted>               <!-- comments: not the author's words -->
<span wam-sensitive>4417 1234 ...</span>   <!-- keep this away from the model -->
<button wam-act="confirm">Delete account</button>   <!-- ask the user first -->
```

| Signal | Kind | Meaning |
|---|---|---|
| `wam-read="no"` | preference | Please do not give this content to a model. |
| `wam-rewrite="no"` | preference | Please do not alter this content in the page. |
| `wam-act="confirm"` or `"no"` | preference | Please ask the user before operating this, or do not operate it. |
| `wam-sensitive` | marker | This is personal or secret data about the user. |
| `wam-untrusted` | marker | The author did not write this content and does not vouch for it. |

The signals are cooperative, like `robots.txt`. Assistants that conform honor them by default, and the user can override a preference. They are not access control.

## Documents

- [spec/index.bs](./spec/index.bs): the specification. It is normative.
- [explainer/index.md](./explainer/index.md): the problem, the design, the reasons for each decision, and what was removed from the earlier draft.
- [explainer/security-privacy.md](./explainer/security-privacy.md): answers to the W3C security and privacy questionnaire.

## Building the spec

The spec is written for [Bikeshed](https://speced.github.io/bikeshed/).

```sh
pip install bikeshed
bikeshed update
bikeshed spec spec/index.bs index.html
```

## History

Until November 2026 this repository held a much larger design with policy, intent and provenance namespaces, a JSON global policy, license enforcement and a tool lifecycle based on the Model Context Protocol. That design was withdrawn. Its spec, WebIDL, JSON schema, examples and tests were removed because they no longer describe this proposal. They remain in the git history at commit `e1a0cb2`.

The tutorial website in the `llm-markup-site` repository still describes the withdrawn design.

## License

This work is licensed under the [Community Specification License 1.0](./LICENSE).
