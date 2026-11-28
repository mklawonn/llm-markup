# Web Agent Markup (WAM) explainer

## Status

This explainer describes the design in [spec/index.bs](../spec/index.bs). The spec is normative. Where this document and the spec differ, the spec is correct.

This is an early proposal. The repository has a reference implementation of the spec's algorithms, with tests. No user agent implements it, and it has had no review by browser vendors or publishers.

## The problem

More and more reading happens through a language model. A reader asks for a summary, an answer, a simpler version or a spoken version, and a model produces it from the author's page. Sometimes the reader never sees the page.

Today the author has no say in how that happens:

- A quotation can be paraphrased, or shown without the sentence that says who said it.
- A disclaimer, a warning or a correction can be dropped.
- Legal text can be reworded.
- Material that was never meant to be used, such as an internal note, can end up in the answer.
- A reader comment can be presented as if the author wrote it.

And the reader cannot tell which words in the answer are the author's and which the model produced.

## Goals

- Let an author state, in the page, what a model may be given, what may be changed, and what must be carried through exactly or always included.
- Make those rules follow the content wherever it is presented: in the page, in a panel, in speech, in a generated document, or in content passed to other software.
- Let the reader tell the author's exact words from generated ones.
- Define the rules so that a user agent can apply and check them mechanically, without relying on the model to comply.

## Non-goals

- **Protection against a misleading author.** The standard takes the author's markup at face value.
- **Guarantees against software that ignores the standard.** It is cooperative, like `robots.txt`.
- **Access control.** The reader can see everything the page renders.
- **Crawling and training.** The IETF AI Preferences work covers how automated systems use content after collecting it.
- **Tools and agents operating a site.** WebMCP covers how a page offers tools.
- **How a user agent talks to its model.** Any protocol can be used.

## The proposal

A set of HTML attributes in three groups, plus a response header and a policy file for page-wide rules.

| Group | Attributes | Purpose |
|---|---|---|
| Policy | `wam-policy-input`, `wam-policy-output`, `wam-policy-memory`, `wam-policy-requires` | What the model may be given, what may be changed, what may be kept, and what must travel together. |
| Intent | `wam-intent-importance`, `wam-intent-category`, `wam-intent-description` | What the content is and how much it matters. |
| Provenance | `wam-provenance-source`, `wam-provenance-citation`, `wam-provenance-operation` | Where content came from and what was done to it. |

### Example

```html
<article>
  <h1>Council audit: what we know</h1>
  <p>Our reporting on the audit so far.</p>

  <blockquote id="q1" wam-policy-output="exact" wam-policy-requires="q1-who">
    The funds were misappropriated.
  </blockquote>
  <p id="q1-who" wam-policy-output="exact">
    So claimed the opposition leader, who provided no evidence.
  </p>

  <p wam-intent-importance="critical" wam-policy-output="exact"
     wam-intent-category="disclaimer">
    No finding of wrongdoing has been made.
  </p>

  <aside wam-policy-input="none">Editor's note, not for publication.</aside>
</article>
```

A reader asks for a summary. A conforming user agent:

- does not give the model the editor's note;
- shows the quotation exactly as written if the summary uses it, together with the sentence that attributes it;
- includes the disclaimer, word for word, in any summary of the article;
- lets the model summarize the reporting paragraph freely;
- shows the reader which words are the author's.

### What an author can say about output

`wam-policy-output` takes a keyword or a list of grants.

| Value | In the author's page | In a summary or other new output |
|---|---|---|
| `auto` (the default) | No changes | May be summarized, rewritten or left out |
| `exact` | No changes | Appears exactly, or not at all |
| `annotate` | Highlights and styling; text unchanged | Exact |
| `reorder` | Children may be reordered | Exact |
| `add` | Generated content may be inserted | Exact |
| `fill` | Form controls may be filled in | Exact |
| `replace` | Content may be rewritten or removed | May be summarized, rewritten or left out |
| `free` | All of the above | May be summarized, rewritten or left out |

Grants can be combined, for example `wam-policy-output="annotate add"`.

The table describes the attribute on an element. A page-wide default is treated differently in one respect: grants in a default apply to the page only, and unmarked content stays summarizable elsewhere unless the default is `exact`. A default describes content the author has not marked, so it should not turn the whole page into one block that can only be quoted in full.

### What must be carried

- **Required content.** `wam-intent-importance="critical"` makes an element required. It is carried into every summary or other new output that uses anything from the section it is in, and it cannot be removed from the page.
- **Companions.** `wam-policy-requires` on an element names other elements that must accompany it wherever it is used. A quotation names its attribution this way.
- **Citations.** Content with `wam-provenance-citation` carries the citation into every output that includes its exact words.

## Design decisions

### A contract for transformation

The subject of the standard is what happens to an author's content on its way to a reader through a model. Every rule is about one of three things: what the model may be given, what may be changed, and what must be carried through.

### The rules follow the content

The rules do not mention tabs, windows or panels. The spec defines an *output* as anything a user agent produces from a document with a model and presents to a reader or passes to other software. A requirement such as "this quotation is exact" applies to all of them. A user agent that keeps content for later keeps the rules with it.

### Locked in the page, free elsewhere, unless the author says otherwise

In the author's own page the reader assumes they are reading the author's words, so unmarked content cannot be changed there. In a summary the reader knows the words are generated, so unmarked content can be summarized or left out. If it could not, no summary would be possible. The author can change either default.

A page with no markup at all is outside the standard.

### No override by the reader

The standard exists to give authors an assurance, and readers the same assurance about what they are shown. A user agent that let a reader switch the rules off could give neither. Where a request cannot be met within the rules, the user agent says so and identifies the original document.

An author who wants content to be adaptable, for example summarized on a small screen or in speech, marks it `replace`.

### Generated text accompanies exact words

A reader can ask for a contract clause in plain English. The user agent shows the generated explanation next to the exact clause, and tells the reader that it kept the original because the author requires it. This is the general rule for exact content: if the model is given it, the output includes it.

### Authors choose the unit

An exact element is included whole or not at all. The author decides how large the unit is by choosing which element to mark. A contract marked as one element is quoted as a whole. A contract with each clause marked is quotable clause by clause.

### Every trigger is mechanical

A user agent cannot tell whether generated text "draws on" a passage. So the rules are triggered by things it can observe: what it gave the model, and what it placed in the output. Exact content that was given to the model must appear. A required element must be carried if anything from its section was used.

This makes the rules conservative. A user agent that does not want a quotation in an answer does not give the quotation to the model.

### The user agent places protected content

The model never writes exact content. Its output refers to a source element, and the user agent inserts that element's text from the source. Changes to the page are a fixed set of operations, each checked against what the author granted before it is carried out. The spec shows how ordinary tool calling can implement this. It does not require the Model Context Protocol or any other protocol.

### The reader can tell what is what

In every output, in every medium, the reader can perceive which words are the author's exact words. On a screen this cannot rely on color alone, and in speech there is an audible cue. Changes to the page are marked and can be undone. When output is saved or passed on as markup, it carries provenance attributes, so the next piece of software knows which parts are exact and where they came from.

The spec requires the outcome and leaves the design of the cues to each user agent.

### Content from others

An author wraps comments and other content they did not write in an element with `wam-provenance-source`. Markup inside it cannot loosen the author's rules or make itself required, and a user agent does not present that content as the author's.

### Reports need the reader's consent

An author can ask for reports when the rules block something, and can run rules in a trial mode that reports without enforcing. A report reveals that a reader uses a model-based user agent, so none is sent unless the reader has agreed for that site. The default is off. A user agent that can ask the reader is expected to ask once per site.

The trial mode suspends only the rules about changing and carrying content. Withholding, retention limits, the marking of exact words and citations stay in force.

## How this differs from the February 2026 draft

The structure and attribute names come from the earlier draft. The main changes:

| Area | Earlier draft | Now |
|---|---|---|
| Coverage | Changes to the page, and what goes into the model | Also every other output: summaries, speech, generated documents, handoffs |
| Output values | `readonly`, `style`, `interaction`, `layout`, `annotation`, `content`, `data`, `append`, `intent`, `mutable` | `auto`, `exact`, `annotate`, `reorder`, `add`, `fill`, `replace`, `free` |
| Script insertion | Allowed by `interaction` | Not allowed. Code cannot be checked for fidelity |
| Model-set metadata | Allowed by `intent` | Not allowed |
| Input values | `none`, `structure`, `text`, `attributes`, `media`, `all` | `none`, `all` |
| Memory values | `none`, `session`, `user`, `training` | `none`, `session`, `user`. Training is left to the IETF work |
| How rules combine | Intersection in the spec, override in the explainer | Nearest ancestor decides. Policy-file constraints and frames act as ceilings |
| Required content | `critical` meant "keep in context" | `critical` means carried into every output that uses its section |
| Dependencies | CSS selectors in the global policy | `wam-policy-requires` on the element. Selectors remain available in policy files |
| Licenses | Rules derived from SPDX identifiers | Removed. Citations travel with exact content |
| Provenance | Attributes, a ledger, tamper detection, automatic revert, confidence scores | Attributes on output and on changed pages. No ledger, tamper detection or confidence |
| Enforcement | A fixed list of Model Context Protocol tools | A requirement that the user agent places protected content and checks operations. No protocol named |
| Tools | `wam_invoke`, intent function and workflow | Removed. See WebMCP |
| Reader override | Not addressed | None |
| Reporting | Automatic | Only with the reader's consent |
| Page policy | JSON in a header or meta tag | A structured header for defaults, and a linked JSON policy file |
| Shadow DOM | Boundary with opt-in inheritance | Content inherits from its host |
| JavaScript API | WebIDL interfaces and events | None |

## Use cases

The [use-cases](./use-cases/) directory has a worked scenario for each of these:

- Summary with a required disclaimer and an attributed quotation
- A spoken answer
- A contract clause explained in plain language
- Highlighting legal text without altering it
- Reordering a list without changing its items
- Filling in a form without changing its labels
- A news quotation that must keep its context
- Reader comments
- Attribution that travels
- Site-wide rules by category
- An archived thread, where two categories apply
- Trying out rules with reporting
- Passing output to other software

## Relationship to other work

This section describes other work as of November 2026.

- **IETF AI Preferences.** Expresses preferences such as "do not train on this", for a URL or path. It does not work inside a document and does not address how content is presented to a reader. <https://github.com/ietf-wg-aipref/drafts>
- **AI Content Disclosure.** A W3C Community Group report with an `ai-disclosure` attribute, by which an author declares that published content was produced with AI. WAM's provenance attributes record what a user agent did after publication. The two should be aligned. <https://github.com/w3c-cg/ai-content-disclosure>
- **WebMCP.** Lets a page offer tools to an agent. WAM defines no tools. <https://github.com/webmachinelearning/webmcp>
- **Search snippet controls.** `data-nosnippet` and `max-snippet` let an author limit what a search engine shows from a page. They are the nearest existing practice to what WAM does.

## Limits

- Software that does not implement the standard ignores it.
- A user agent can check that exact content is unchanged, that required content is present and that companions travel together. It cannot check that generated text is fair to the source.
- The rules are conservative. A page with many exact elements will produce outputs that quote heavily, or outputs that leave those elements out.
- A user agent that works from screenshots has given the model everything visible, so it has to include every visible exact element or blank it first.
- Operating a page's controls, such as clicking buttons, is outside the standard. Only filling in form controls is covered.

## Open questions

The spec lists its open issues in its final sections. The main ones are a checkable definition of "visible and legible" for annotation, whether authors need to set the scope of required content explicitly, how assistive technology that uses a model should be treated, and alignment with the `ai-disclosure` attribute.
