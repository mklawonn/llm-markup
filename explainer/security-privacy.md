# Security and privacy self-review

This document answers the questions in the W3C TAG [Self-Review Questionnaire: Security and Privacy](https://www.w3.org/TR/security-privacy-questionnaire/) for the design in [spec/index.bs](../spec/index.bs). Section names below refer to that spec.

**What information does this feature expose, and for what purposes?**

Two things can reach a website.

- *Reports.* If an author asks for reports and the reader has agreed for that origin, the user agent tells the site when the author's rules blocked something. A report names the document, the rule and the element. This lets authors see whether their markup works.
- *Provenance entries in the page.* When a user agent changes a page, it records the kind of change in an attribute on the changed element. Page scripts can read it.

Both reveal that the reader uses a model-based user agent.

**Do features in your specification expose the minimum amount of information necessary to implement the intended functionality?**

Reports are off until the reader allows them, and they carry no document content, no model input or output, no reader request and no identity. Provenance entries carry an operation name and an optional short explanation.

**Do the features in your specification expose personal information, personally identifiable information, or information derived from either?**

No. Reports are sent without credentials.

**How do the features in your specification deal with sensitive information?**

An author can withhold content from a model with `wam-policy-input="none"`, and can limit how long content is kept with `wam-policy-memory`. The spec has no separate category for sensitive data.

**Does data exposed by your specification carry related but distinct information that may not be obvious to users?**

A report shows that a reader's user agent attempted something the rules blocked, which hints at what the reader asked for. This is the reason reports need consent.

**Do the features in your specification introduce state that persists across browsing sessions?**

The reader's choice about reports for a site persists. Content may be kept across sessions only where the author set `wam-policy-memory="user"`, and it is kept together with the author's rules.

**Do the features in your specification expose information about the underlying platform to origins?**

No.

**Does this specification allow an origin to send data to the underlying platform?**

Yes. A page sends policy keywords, category labels and free-text descriptions (`wam-intent-description`) that a user agent may pass to a model. The spec trusts the author for these. They are ignored inside content the author marks as coming from someone else.

**Do features in this specification enable access to device sensors?**

No.

**Do features in this specification enable new script execution or loading mechanisms?**

No. Content a user agent inserts into a page cannot contain script, and a user agent does not run model-supplied script in a WAM document. A policy file is fetched as JSON and must be same-origin or readable under CORS.

**Do features in this specification allow an origin to access other devices?**

No.

**Do features in this specification allow an origin some measure of control over a user agent's native UI?**

An author's rules determine what a user agent may show. Exact content that the model was given appears as written, required content appears when its section is used, and the user agent marks which words are the author's. The author does not control how any of this looks or sounds. A document that requests reports can cause the user agent to ask the reader for consent. The spec says a user agent should not ask again for the same origin once the reader has answered.

**What temporary identifiers do the features in this specification create or expose to the web?**

None.

**How does this specification distinguish between behavior in first-party and third-party contexts?**

A framed document follows its own rules, and cannot be looser than what the embedding document set on the frame element. Content an author marks with `wam-provenance-source` is third-party content: markup inside it can only tighten policy, and it is not presented as the author's.

**How do the features in this specification work in the context of a browser's Private Browsing or Incognito mode?**

The spec says nothing specific about these modes. Its retention limits apply in the same way.

**Does this specification have both "Security Considerations" and "Privacy Considerations" sections?**

Yes.

**Do features in your specification enable origins to downgrade default security protections?**

No. The rules restrict what a user agent does with a document's own content. Grants such as `replace` permit changes to that document only, and inserted content cannot contain script.

**What happens when a document that uses your feature is kept alive in BFCache instead of getting destroyed after navigation?**

Nothing specific. Policy is evaluated from the state of the document when content is collected and before each change.

**What happens when a document that uses your feature gets disconnected?**

Nothing specific.

**Does your spec define when and how new kinds of errors should be raised?**

No errors are raised to the page. An attribute value that is not allowed is read as the most restrictive value. A policy file that cannot be used causes the whole document to be withheld from the model.

**Does your feature allow sites to learn about the user's use of assistive technology?**

Not directly. Assistive technology that uses a model is a user agent under the spec, so a report or a provenance entry from it would look like one from any other user agent. The spec lists the treatment of such software as an open issue.

**What should this questionnaire have asked?**

*Misleading markup.* An author can mark content misleadingly, and the feature would then mislead the reader. The spec states that it trusts the author and does not try to detect this.

*Third-party content used against the author.* The spec limits this. Inside content marked with `wam-provenance-source`, policy attributes can only tighten and every other attribute is ignored, so a comment cannot open the page to rewriting or force itself into every summary. This depends on the author marking such content.

*The feature used against the reader.* An author can require content to be included and can prevent paraphrase, and the reader cannot override that. The user agent tells the reader when a request was declined or content was left out because of the author's rules, and identifies the original document so the reader can consult it.
