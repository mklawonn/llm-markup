# Web Agent Markup (WAM) explainer

## Status

This explainer describes the design in [spec/index.bs](../spec/index.bs). The spec is normative. Where this document and the spec differ, the spec is correct.

This is an early proposal. It has no implementation, no tests, and no feedback from browser vendors or publishers yet.

An earlier and much larger design was withdrawn in November 2026. [What was removed](#what-was-removed-from-the-earlier-draft) explains why.

## The problem

Browsers, browser extensions and automation tools now connect language models to web pages. The model reads the page. In some products it also changes what the user sees, or clicks and types on the user's behalf.

A page author knows things about the page that this software cannot reliably work out:

- which parts hold the user's account numbers, one-time codes or health data;
- which parts were written by strangers, such as comments and reviews;
- which buttons do something that is hard to undo;
- which text has to be shown exactly as written, such as a contract or a quotation.

There is no standard way for the author to say any of this to the software. Each product guesses.

## Goals

- Let authors mark parts of a page with a small set of signals that any assistant can read.
- Define what software that honors the signals has to do, in terms that can be tested.
- Keep the user in charge of their own assistant.
- Add no new way for a page to influence a model.

## Non-goals

- **Access control.** The user can see everything the page renders. So can the user's software. The signals are cooperative, like `robots.txt`.
- **Crawling and training.** The IETF AI Preferences work covers how automated systems use content after collecting it.
- **Tools.** WebMCP covers how a page offers tools to an agent.
- **Labelling content that the author produced with AI.** The W3C AI Content Disclosure report covers that.
- **How a browser talks to its model.** That is internal to each product.

## The proposal

Five HTML attributes and one HTTP response header.

Three attributes are **preferences**. They say what the author would like.

| Attribute | Values | Meaning |
|---|---|---|
| `wam-read` | `auto`, `no` | `no`: please do not give this content to a model. |
| `wam-rewrite` | `auto`, `no` | `no`: please show this content as I wrote it. |
| `wam-act` | `auto`, `confirm`, `no` | `confirm`: please have the user confirm before operating this. `no`: please do not operate this. |

`auto` means the author states no preference. An element without the attribute inherits the value of its nearest ancestor that has one. When no ancestor and no header sets a preference, the value is `auto`.

Two attributes are **markers**. They describe the content.

| Attribute | Meaning |
|---|---|
| `wam-sensitive` | This is personal or secret data about the user. |
| `wam-untrusted` | I do not vouch for this content. |

The `WAM-Signals` response header sets the same signals for a whole document:

```http
WAM-Signals: rewrite=no, act=confirm
```

### Example

```html
<main>
  <article wam-rewrite="no">
    <h1>Court ruling, full text</h1>
    <p>...</p>
  </article>

  <h2>Reader comments</h2>
  <div wam-untrusted>
    <p>...</p>
  </div>

  <p>Account number: <span wam-sensitive>4417 1234 5678 9113</span></p>

  <button wam-act="confirm">Delete account</button>
</main>
```

### What a conforming assistant does

| Signal | Behavior by default | Can the user override it |
|---|---|---|
| `wam-read="no"` | The content is not given to the model in any form. In screenshots it is blanked out. The assistant may be told that something was withheld. | Yes, at whatever scope the assistant offers, such as one request or one origin. |
| `wam-rewrite="no"` | The content is not replaced, removed, reordered, hidden or altered in the page, and nothing is inserted into it. Highlights, outlines and underlines are still allowed. | Yes. |
| `wam-act="confirm"` | The user confirms each action in a prompt the page cannot touch. Filling a form field counts as an action. | Yes. |
| `wam-act="no"` | The assistant does not operate the element. | Yes. |
| `wam-sensitive` | The content is withheld in the same way as `wam-read="no"`. If the user chooses to share it, it is not kept afterwards and not used for training or memory. | Only for one request, and only after being told the page marks it as sensitive. |
| `wam-untrusted` | If the content is given to the model, it is labelled as untrusted by a means that does not depend on text the content could contain. | Not applicable. The marker restricts nothing by itself. |

Whenever an assistant rewrites anything in a page, with or without a signal present, it shows the user that it did so and lets the user see the original.

## Scenarios

### A bank statement

```html
<table>
  <tr><th>Account</th><td wam-sensitive>GB29 NWBK 6016 1331 9268 19</td></tr>
  <tr><th>Balance</th><td wam-sensitive>£4,210.55</td></tr>
</table>
<a href="/help/fees">How fees work</a>
```

The user asks the assistant to explain a fee. The assistant can read the help content. The account number and balance stay on the device unless the user decides to share them for that one request.

The bank and the browser want the same outcome here. That is why this marker is the part of the proposal most likely to be honored widely.

### Webmail and product reviews

```html
<div class="message-body" wam-untrusted>
  ... the text of an email from someone else ...
</div>
```

Text written by other people is the main route for prompt injection. The site knows exactly where that text is. The marker tells the assistant, and the assistant labels the content as untrusted when it passes it to the model.

A site that hosts user-uploaded pages can mark whole documents from the server:

```http
WAM-Signals: untrusted
```

### Text that must stay as written

```html
<blockquote wam-rewrite="no" cite="https://example.org/speech">
  Four score and seven years ago ...
</blockquote>
```

The user asks the assistant to simplify the page. The commentary is simplified in place. The quotation is left as it is. The assistant can still highlight it or explain it in a side panel.

### Actions that are hard to undo

```html
<form action="/orders" method="post">
  ...
  <button wam-act="confirm">Place order</button>
</form>
```

The assistant can fill the form. Before it submits, the user sees a prompt from the browser that names the action and the site.

### Controls meant for a person

```html
<label wam-act="no">
  <input type="checkbox" name="consent"> I have read and agree to the terms
</label>
```

The author asks that an assistant not tick the box. The user can tick it, or can allow the assistant to do so through the assistant's own controls.

## Design decisions

### Authors state preferences, and the user decides

The earlier draft let authors set hard limits on the user's assistant, with editing forbidden unless the author opted in. That would have blocked translation and simplification of content the user can already read, with no way for the user to say otherwise.

In this draft an assistant honors every signal by default and never ships with overrides switched on. The user can override a preference through the assistant's own settings or prompts. Page content and model output can never create an override. That includes a model's reading of something the user typed in a chat: the decision has to reach the assistant's own code directly, for example through a button.

`wam-sensitive` has a stricter rule because it protects the user: an override is for one request, after the user has been told.

### The assistant's own code applies the signals

A model may not follow instructions. The spec therefore places every requirement on the software between the page and the model. Passing content to a model with a note to ignore it does not count as withholding it.

### Signals never grant anything

A page could set `wam-act="auto"` on a purchase button and hope that an assistant reads this as permission. The spec forbids that reading. A signal can add care. It cannot remove a safeguard the assistant would otherwise apply.

### Keywords only

Every signal is a keyword or a boolean. The earlier draft passed author-written descriptions and "optimized system prompts" to the model. That gave pages a privileged channel into the model's context, which is the thing prompt injection defenses try to prevent. This draft has no free-text signal.

### One inheritance rule, with one exception

The nearest ancestor that sets a preference decides it. This is how the HTML `translate` attribute works, and authors already understand it.

The exception covers places where a second party supplies markup. Inside untrusted content, an attribute can only make the inherited value more restrictive. A comment that carries `wam-read="auto"` cannot undo the page's `wam-read="no"`. In a framed document, no value is less restrictive than the value on the frame element.

Markers cannot be removed by descendants at all.

### An invalid value means `no`

A misspelled value such as `wam-read="none"` is treated as `no`. The author clearly meant to restrict something, and a keyword added in a later version should make older software more careful.

### Nothing is reported to the page

The earlier draft wrote provenance attributes into the page and fired events when the assistant changed something. That told every page script that the visitor uses an assistant, and what it did.

In this draft the record of changes stays inside the assistant, and the assistant does not report to the page whether signals were honored. A page can still notice the effects of a rewrite or an action, as it can today.

### No dependency on a model protocol

The earlier draft required the browser to expose a fixed list of Model Context Protocol tools. Products connect a browser to a model in different ways, and nothing about interoperability between pages and assistants depends on the shape of that connection.

Conformance is defined by outcomes: what is withheld, what is left unchanged, what is confirmed, and what is disclosed. These can be tested by putting a test double in place of the model. A product can use function calling, MCP or anything else.

### `wam-rewrite` covers the page only

Assistants today mostly answer in a side panel and do not edit the page. A signal about in-page changes cannot also control what an assistant says elsewhere, and the spec does not pretend that it does. An author who wants content left out of an assistant's processing uses `wam-read`.

## What was removed from the earlier draft

| Removed | Reason | Where the concern is handled now |
|---|---|---|
| Model Context Protocol tool list and lifecycle | Internal to each product. Listing every element inside tool definitions does not scale. | Not specified. |
| `wam_invoke`, intent function and workflow, tool schemas | Duplicates WebMCP. | WebMCP. `wam-act` applies to forms that tools submit. |
| Nine output tokens (`style`, `layout`, `data`, and others) | The review behind this revision found no product that edits pages at that level of detail. One token allowed script insertion. | `wam-rewrite` and `wam-act`. |
| Input channels (`structure`, `text`, `attributes`, `media`) | Complex, and the two default values in the draft contradicted each other. | `wam-read` and `wam-sensitive`. |
| `wam-policy-memory`, including `training` | Duplicates the IETF vocabulary. The default could not hold across a multi-turn session. | IETF AI Preferences. `wam-sensitive` carries a retention limit. |
| License enforcement from SPDX identifiers | Puts legal interpretation in the browser. Whether a license term applies to a private, on-device change is a legal question. | Removed. `rel="license"` remains available for declaring a license. |
| Provenance attributes, ledger, integrity checks and revert | Conflicts with frameworks that re-render the page. Reveals assistant use to page scripts. | A disclosure requirement on the assistant, kept out of the page. |
| Confidence scores and citations | No way to calibrate or verify them. | Removed. |
| Intent descriptions, lexicon and system prompts | A channel for page text to reach the model with elevated standing. | Removed. |
| JSON Global Policy, category rules, dependencies, `report-to`, `report-only` | Large surface, and several rules conflicted. `report-only` let violations proceed. | The `WAM-Signals` header. |
| Normative context format (HTML fragment, whitespace rules) | Products use accessibility trees and screenshots as well as markup. | The spec defines what must be withheld, in any form. |
| Shadow DOM policy boundaries with opt-in inheritance | A page-level restriction did not reach component content by default. | Shadow content inherits from its host. |
| WebIDL, JavaScript API and events | Described a design that the last refactor had already replaced. | No script interface. |
| Conformance tests | No implementation existed, and several tests asserted nothing. | To be rebuilt alongside a reference implementation. |

## Relationship to other work

This section describes other work as of November 2026.

- **IETF AI Preferences.** The working group's vocabulary has labels such as `train-ai` and `search`, attached to a URL or path through a `Content-Usage` header or `robots.txt`. Its drafts leave embedding inside a content format to that format. WAM works at the level of elements and concerns an assistant acting for a user on an open page. The `WAM-Signals` header uses the same structured field form as `Content-Usage`. <https://github.com/ietf-wg-aipref/drafts>
- **WebMCP.** A draft from the W3C Web Machine Learning Community Group that lets a page register tools for an agent. WAM defines no tools. <https://github.com/webmachinelearning/webmcp>
- **Content Trust Markers.** An explainer that proposes an `untrusted` attribute for the same purpose as `wam-untrusted`. If it is standardized, `wam-untrusted` should be withdrawn in its favor. That explainer says sensitivity is outside its scope. <https://github.com/explainers-by-googlers/content-trust-markers>
- **AI Content Disclosure.** A W3C Community Group report that defines an `ai-disclosure` attribute for content an author produced with AI. WAM's disclosure requirement is about changes the user's own assistant made. <https://github.com/w3c-cg/ai-content-disclosure>
- **HTML `translate` and `data-nosnippet`.** Existing element-level signals that software honors voluntarily. WAM follows the same model.

A W3C working group for the agentic web was being chartered in late 2026, with markup-based descriptions and content trust levels in its draft scope. That group is the likely place to propose this work.

## Limits

- Software that does not implement the spec ignores the signals.
- Blanking out content in screenshots is costly, and it cannot cover text that a page paints from a different element.
- An assistant that runs model-written script in a page has to treat that as reading, rewriting and acting on the whole page, so any restrictive signal on the page blocks it unless the user overrides.
- An author can use `wam-read="no"` to keep unfavorable content away from the user's assistant. The spec answers this by letting the assistant say that something was withheld and by letting the user override.
- The signals cover the document's elements. They do not cover the URL, cookies or network traffic.

## Open questions

The spec lists open issues in its final sections. The main ones are how assistive technology that uses a model should be treated, how `wam-untrusted` converges with Content Trust Markers, and whether the header is needed in addition to attributes on the root element.

## Next steps

1. Write a reference implementation of the effective value algorithm, with tests.
2. Build a browser extension that applies the requirements to an existing agent, to learn what is hard to implement.
3. Take the proposal to the group being chartered for agentic web work.
