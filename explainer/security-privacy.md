# Security and privacy self-review

This document answers the questions in the W3C TAG [Self-Review Questionnaire: Security and Privacy](https://www.w3.org/TR/security-privacy-questionnaire/) for the design in [spec/index.bs](../spec/index.bs). Section names below refer to that spec.

**What information does this feature expose, and for what purposes?**

None to websites by design. The feature consists of markup and a response header that the site itself writes. An assistant reads them. The spec defines no script interface, and "Exposure to the page" forbids an assistant from reporting to a page whether signals were honored or overridden. A page can still observe the effects of rewrites and actions, as it can without this spec, and can infer an override from an action on an element it marked `wam-act="no"`.

**Do features in your specification expose the minimum amount of information necessary to implement the intended functionality?**

Yes. Information flows from the page to the assistant only.

**Do the features in your specification expose personal information, personally identifiable information, or information derived from either?**

No. The `wam-sensitive` marker works in the other direction. It tells an assistant where personal data is so that the assistant can keep it out of model input.

**How do the features in your specification deal with sensitive information?**

Content marked `wam-sensitive` is withheld from the model by default. A user can share it for a single request after being told that the page marks it as sensitive. Shared content is not kept after the request and is not used for training or memory.

**Does data exposed by your specification carry related but distinct information that may not be obvious to users?**

No.

**Do the features in your specification introduce state that persists across browsing sessions?**

The spec requires none. An assistant may store a user's override settings, as it stores any other preference. An assistant keeps a record of each in-page rewrite, outside the document, for as long as the rewrite is in effect.

**Do the features in your specification expose information about the underlying platform to origins?**

No. The feature gives a page no new interface for detecting an assistant. In-page rewrites and simulated input can be detected by ordinary means, as they can without this spec.

**Does this specification allow an origin to send data to the underlying platform?**

A page sends keywords and booleans to the assistant. No author-written free text is carried by any signal, so the feature does not give a page a new way to place text in front of a model.

**Do features in this specification enable access to device sensors?**

No.

**Do features in this specification enable new script execution or loading mechanisms?**

No.

**Do features in this specification allow an origin to access other devices?**

No.

**Do features in this specification allow an origin some measure of control over a user agent's native UI?**

A page can cause a confirmation prompt to appear by setting `wam-act="confirm"`. The assistant controls the prompt's content and appearance. A page could set `confirm` on many controls to make an assistant tedious to use. A user can override the preference.

**What temporary identifiers do the features in this specification create or expose to the web?**

None.

**How does this specification distinguish between behavior in first-party and third-party contexts?**

A framed document cannot relax a preference that the embedding document set on the frame element. Restrictive signals that a framed document sets apply only inside the frame. An embedding document can mark a frame as untrusted.

**How do the features in this specification work in the context of a browser's Private Browsing or Incognito mode?**

The same way. Nothing the spec requires needs to persist after the document is closed.

**Does this specification have both "Security Considerations" and "Privacy Considerations" sections?**

Yes.

**Do features in your specification enable origins to downgrade default security protections?**

No. The spec states that a signal can never be a reason for an assistant to do something it would not otherwise do. `auto` is not permission.

**What happens when a document that uses your feature is kept alive in BFCache instead of getting destroyed after navigation?**

Nothing specific. Signals are evaluated from the current state of the document each time an assistant collects content or is about to act.

**What happens when a document that uses your feature gets disconnected?**

Nothing specific.

**Does your spec define when and how new kinds of errors should be raised?**

No errors are raised to the page. An unrecognized attribute value is treated as `no`. An unparseable header is ignored.

**Does your feature allow sites to learn about the user's use of assistive technology?**

No. The spec forbids an assistant from changing what is exposed to assistive technology because of a signal. How assistive technology that itself uses a model should be treated is an open issue in the spec.

**What should this questionnaire have asked?**

*Can a page use the feature to attack or mislead an assistant?* The spec's security considerations cover this. In brief: signals carry no free text; attributes inside untrusted content can only restrict; `auto` grants nothing; confirmation prompts appear in user interface the page cannot affect; and signals are checked immediately before each action.

*Can a page use the feature against the user's interests?* An author can ask that an assistant not read content the user would want it to read. An assistant can tell the user that content was withheld, and the user can override the preference.
