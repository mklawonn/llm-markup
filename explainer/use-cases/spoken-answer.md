# Use Case: A Spoken Answer

## Scenario
A reader asks a voice assistant: "How do I take this medicine?" The assistant answers from the maker's product page. The page has a dosage instruction that must be read exactly, and a long safety notice that must always be mentioned. Reading the whole notice aloud takes a minute, which is too long for the answer.

## The Problem
Speech has no page to restore and no typeface to mark exact words. The reader needs to hear which words are the maker's. The assistant also needs a way to deal with the long notice that the author accepts.

## The Solution
The maker marks the dosage `exact`. It marks the notice `critical`, and also `replace`, which tells the user agent that a faithful short version may stand in for the notice (Guidance for authors).

```html
<section id="use">
  <p id="dosage" wam-policy-output="exact">Take one tablet twice a day with food.</p>
  <p id="notice" wam-intent-importance="critical" wam-policy-output="replace">
    Do not take this medicine if you are pregnant ...
  </p>
</section>
```

### Outcome
A conforming user agent does the following.

1. The answer is spoken, so it is a derived output (Terminology). Medium does not change the requirements (Telling the reader what is what).
2. `#dosage` is exact and given to the model, so the user agent speaks its text word for word, taken from the page and not from the model (Derived output, "Obligations" item 1).
3. It plays an audible cue around the spoken dosage, because speech requires one. The form of the cue is the user agent's choice (Telling the reader what is what, item 1).
4. The reader can ask where the words came from, and the user agent can name the page and its citation, if any (item 2).
5. `#notice` is required and its scope, `use`, is used, so it must be carried (Obligations, item 3). Its page grants include `replace`, so it is replaceable. A generated segment that represents it can carry it, if the notice was given to the model in full (Obligations, "carried"; Derived output, "Structure"). The user agent speaks a short version, without the cue, because it is not exact.
6. Had the notice been marked only `exact`, only an exact inclusion could carry it. If it could not be read aloud in full, the obligation could not be met. The user agent would leave out the content that triggers it or decline, and say so (Derived output, "When an obligation cannot be met").

The specification cannot check that the short version is fair to the notice (Security considerations, "Limits of checking"). A spoken answer is not markup, so provenance is carried by whatever means the format has (Provenance marking, "On derived output").
