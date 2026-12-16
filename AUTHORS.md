# Authors

Human-Centered Universe is an open, evolving, collaborative book and interactive narrative universe.

This file records **principal creative authorship and long-term authorship roles**. It does not replace Git history, pull-request history, per-story metadata, or the broader contributor record in `CONTRIBUTORS.md`.

## Founding Author

### Murat Delen

**Role:** Founding Author · Core Architect

**GitHub:** https://github.com/muratdelen

Primary founding contributions include:

- originating and developing the Human-Centered Universe concept,
- establishing the living-book and interconnected story-node architecture,
- defining the HUMAN / LIGHT / DARK three-center narrative model,
- developing the Observer, branching, fork, and relational narrative concepts,
- shaping the open and expandable publishing model,
- integrating book, software, interactive reading, games, audio, video, translation, and community contribution into one shared universe.

## Authorship model

Human-Centered Universe does not use a single-author model for all future content.

A person may be credited as an author when they make a substantial original creative contribution such as:

- writing an original story or chapter,
- creating original narrative structure or worldbuilding,
- writing substantial dialogue or character material,
- creating an original adaptation that qualifies as a new authored work,
- creating substantial original audiovisual or interactive narrative content.

Translation, editing, software development, review, illustration, narration, research, cultural review, and other contributions are important but may be recorded primarily in `CONTRIBUTORS.md` unless the contribution also qualifies as authorship.

## Story cover bylines

When creating a story, record each original creator in [the story authorship registry](stories/authorship.json) with the verified GitHub login, the creator-approved public profile name, and the `original-author` role. Keep that creation credit when an editor or translator updates the story. The reader uses the recorded public name, not commit authors or a live GitHub lookup. The account `muratdelen` has the approved cover form **Murat DELEN**. If no creator is recorded, the cover omits the byline.

## Attribution principles

Authorship and contribution credit should be:

- based on actual contribution,
- visible and traceable,
- preserved through Git history where possible,
- connected to stable story or asset identifiers,
- independent of organizational rank,
- updated when new substantial authors join the shared universe.

No contributor is required to transfer copyright merely to participate.

Creative contributions accepted into the shared universe are distributed under **CC BY-SA 4.0** unless a specific rights notice states otherwise.

Software contributions are distributed under **AGPL-3.0**.

## Story-level authorship

As the universe grows, each story or creative asset should identify its own authors and contributors in its metadata where technically practical.

Recommended fields include:

```json
{
  "authors": [
    {
      "name": "Author Name",
      "github": "github-username",
      "roles": ["story-author"]
    }
  ],
  "contributors": [
    {
      "name": "Contributor Name",
      "github": "github-username",
      "roles": ["translator", "illustrator", "reviewer"]
    }
  ],
  "license": "CC-BY-SA-4.0"
}
```

This allows the universe to grow without losing authorship provenance.

---

**Authorship creates origin. Contribution creates continuity. Connection creates the shared universe.**
