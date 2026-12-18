# Contributing

Human-Centered Universe is an open, living narrative graph. Contributions should preserve human dignity, visible authorship, cultural difference, and the distinction between established knowledge and speculation.

## Recommended workflow

Begin with the [story writer](https://human-centered-computing.github.io/human-centered-universe/write-story.html) and follow the [book creation rules](BOOK-CREATION.md). The source draft remains on the author's device. Only after writing the title and story may the author explicitly prepare an optional AI handoff. The human author decides whether to share it.

The writer’s optional idea questions only prepare copyable brainstorming text; nothing is sent to an AI or to GitHub. You can paste the chosen manuscript or import a local UTF-8 text file, add a cover (via upload or paste where supported) and its description, and download a local review ZIP. When storage is available, the browser saves the current story’s draft, review step, and locally prepared cover. Clear asks for confirmation and affects only that story’s draft, not downloads or other stories. GitHub opens in a separate tab. The preview distinguishes an inherited story’s published credit from the new creator, whose identity the reviewer must confirm. If the source is not in the public index, it remains unverified. This static site has no authenticated review-submission service. Sign in to GitHub there if needed; the ZIP stays on your device until you submit content you have reviewed and are authorized to share.

Before opening an authorized draft pull request, check the proposed story ID against the registry, confirm any inherited prior-story link, prepare the repository files, validate the required story metadata and build the reader. Human review and actual publication remain separate steps.

## Story requirements

Every accepted main-universe story must:

- have a unique stable story ID,
- contain `content/en.md`,
- preserve translations under the same ID,
- have HUMAN / LIGHT / DARK center weights that sum to 100,
- identify a primary center,
- remain compatible with the three-center model,
- clearly separate real scientific claims from speculation when relevant.

Existing `BRG-*` and `COM-*` IDs are historical technical identifiers. They do not define a fourth center or a permanent conceptual category.

## Translation contribution

Add `content/<language-code>.md` and declare that language in the story metadata. A translation does not receive a new story ID.

## Cultural adaptation

A cultural adaptation is not a translation. Create a new story node and preserve explicit relationships to related stories without inventing a single historical or theological origin.

## Branch naming

Suggested patterns:

- `story/human/<slug>`
- `story/light/<slug>`
- `story/dark/<slug>`
- `translation/<language>/<story-id>`
- `experiment/<slug>`

## Git as narrative architecture

- branch = possible reality
- commit = recorded reality
- pull request = proposed reality
- merge = reality entering the shared main universe
- conflict = incompatible realities meeting
- fork = alternative universe
- history = memory

> **Commit creates reality. Connection transforms meaning.**


## Contribution licensing

Human-Centered Universe uses an **inbound = outbound** contribution model:

- source code and software contributions are accepted under **GNU AGPL-3.0**,
- original story, book, translation, artwork, audio, video, animation, narrative, and other creative contributions are accepted under **CC BY-SA 4.0**.

Contributors retain copyright in their original contributions. By submitting a contribution for inclusion, the contributor confirms that they have the necessary rights to license that contribution under the applicable project license.

Do not submit third-party or personal material unless its rights, consent, and license status are clear.

For mixed interactive works, separate code from creative assets where practical:

- application/game code → AGPL-3.0,
- story, dialogue, images, audio, video, worldbuilding and other expressive content → CC BY-SA 4.0.

Accepted adaptations of existing HCU creative content must preserve the attribution and ShareAlike requirements of CC BY-SA 4.0.


## Attribution metadata

Meaningful new story, translation, artwork, audio, video, game-narrative, or other creative contributions should include attribution metadata where technically practical.

At minimum, preserve:

- author or contributor name,
- GitHub username or another stable public identifier when available,
- contribution role,
- story or asset identifier,
- applicable license,
- whether the work is original, translated, or adapted.

Use `AUTHORS.md` for principal creative authorship and `CONTRIBUTORS.md` for the broader contributor registry.

Git history is part of the attribution record and should not be intentionally rewritten merely to remove legitimate contribution credit.
