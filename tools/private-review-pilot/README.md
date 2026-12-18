# Private story-review pilot (not deployed)

This opt-in pilot accepts a draft from the existing writer only after the contributor
signs in with their own GitHub account and confirms submission. It does not upload
anything to GitHub, create a PR, download a ZIP, or publish a story. The server only
looks up the authenticated GitHub account's numeric ID and login; it requests no
repository scope and does not store the OAuth token or ask for an email.

## What is ready and what is not

- This draft adds only a backend and a loopback HTTP test. The Pages writer is
  unchanged and will not call this backend until a separately reviewed integration
  is enabled.
- No real OAuth application, access token, public hostname, credential, or hosting
  is configured by this repository. The tests replace both GitHub HTTP calls.
- Before a limited pilot, the owner must approve a host, register the GitHub OAuth
  application and exact HTTPS callback, configure secrets through that host, and
  designate the human reviewers and consent / access / retention / deletion rules.
  Do not check in secrets, publish a queue path, or enable direct submission until
  the owner has approved those safeguards and a real round trip has been tested.
- Tests: `node --test tools/private-review-pilot/server.test.mjs` (Node 22+).

## Editor integration contract

1. In response to an intentional click, generate a fresh cryptographically random
   32-byte base64url nonce and open a popup at
   `<approved HTTPS API origin>/auth/start?nonce=<nonce>`. Do not use
   `noopener` for this one popup: the server's fixed-destination callback uses
   `window.opener.postMessage`. Keep the popup reference. The editor must only
   accept a message from that exact API origin, that same popup object, with
   type `hcu-review-auth` and the exact nonce. The response carries
   `{type,nonce,ticket,login}` or `{type,nonce,error}`. Keep the ticket in memory,
   never in a URL, logs, persistent storage, or a public asset. Clear it after
   completion and on expiration. GitHub sends its access token only to the server.
2. After sign-in, show the GitHub login and the exact content to be submitted.
   Explain that authorized reviewers, not the public, will receive it. Do not send
   on login, on paste, on preview, or without explicit confirmation.
3. On confirmation send `POST /submissions` with
   `Authorization: Bearer <ticket>`, `Content-Type: application/json`, no cookies.
   Send `{title,body,language,cover?,consent:true}`. The optional cover is
   `{pngBase64,alt}` (raw base64 PNG, not a data URL) from the writer's explicit
   local sanitization. The server enforces the registered language catalog, size
   and basic PNG shape; captured content is still untrusted. No client-supplied
   author ID, login, email, or prior-story data is accepted.
4. A successful response is HTTP 201 `{receipt,status:"in_review"}`. A retry
   of that same ticket returns the original receipt with 200 without another
   enqueue. The editor should say “İncelemeye alındı,” not “Yayımlandı.”
   Invalid or expired login requires restarting from the final action.
   Server allows only the HCU Pages origin `https://human-centered-computing.github.io`.

## Limited staging deployment

Run a single Node 22+ process bound to 127.0.0.1, behind an HTTPS reverse proxy,
with process secrets `HCU_GITHUB_CLIENT_ID`, `HCU_GITHUB_CLIENT_SECRET`,
`HCU_GITHUB_REDIRECT` (the approved external origin plus `/auth/callback`),
`HCU_QUEUE_DIR` (0700 persistent operator-controlled directory outside all public
roots), `HCU_PILOT_GITHUB_IDS` (comma-separated numeric GitHub user IDs explicitly
approved for the pilot), and optionally `PORT`. Start using
`node tools/private-review-pilot/server.mjs` from a checkout containing the writer
language catalog.

The edge must limit request rate/connection count, cap bodies and streaming time,
avoid logging OAuth callback query strings, request bodies or Authorization headers,
and leave the opener link working for the intended callback. The OAuth origin must
serve only trusted code. No public browsing or serving of queue JSON. Queue review
must use least-privilege authenticated operator access; do not execute any submitted
content or render untrusted submission fields as HTML. Before a real pilot,
define and enforce data retention/deletion and approved backups; use safe cover
decoding/re-encoding before showing any submitted image to reviewers. Never expose
the private queue directory through the reverse proxy.

The bounded queue is a pilot store, not a public review dashboard. Its maximum
is 200 records counted on startup, with exclusive record creation; records are
written in 0600 mode. In-memory challenges and tickets expire after five minutes
and are lost on restart. For multiple instances or release beyond the allowlisted
pilot, replace ephemeral state and local files with durable transactional storage,
explicit reviewer RBAC, stricter quotas and operational monitoring. No automatic
publication path may be added to the receipt endpoint.

Primary reference: [GitHub OAuth authorization flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps).

## Optional GitHub private review intake

The default remains the owner-only local queue. To enable the GitHub-backed pilot, an owner must choose a **dedicated private, non-fork intake repository**, never the public book repo or another repository with publishing, Actions, webhooks, or synchronization. Provision a named review branch with an initial commit and a separate GitHub App installed on only that repository. Give the app repository Contents: write and Metadata: read, no organization or other repository permissions. GitHub App contents permission is not filesystem-path scoped; the dedicated repository isolates that permission. Keep ordinary submitter OAuth and server-to-server App credentials separate. Reviewers must be explicitly authorized; repository collaborators can read queued content.

- Set `HCU_QUEUE_BACKEND=github-private`.
- Set `HCU_INTAKE_APP_ID`, `HCU_INTAKE_INSTALLATION_ID`, `HCU_INTAKE_REPOSITORY_ID` (immutable numeric values), exact case `HCU_INTAKE_OWNER` and `HCU_INTAKE_REPOSITORY`, and the pre-existing `HCU_INTAKE_BRANCH`.
- Inject the GitHub App PEM in `HCU_INTAKE_APP_PEM` via the server secret manager. Never copy it into frontend, repository, or logs.
- Disable Actions, Pages, external integrations and public visibility changes; enforce private-only repository visibility as an organization policy. GitHub metadata checks and a Contents write are separate requests, not an atomic privacy lock. Don't enable this mode in an organization that cannot enforce privacy. Set documented consent/data retention and a repository-history/backup deletion protocol; deleting a file from the latest branch does **not** purge Git history. An owner must review these rules before storing real manuscripts.

The adapter mints a short-lived, least-privilege App token for the single numeric repository and verifies that GitHub returned exactly that private repository. It checks pinned repository identity, private visibility and no Pages shortly before creating `intake/<receipt>.json`. A create uses no existing-file SHA, never edits an existing receipt, and never publishes, opens PRs, or merges. For a lost response or conflict it checks exact bytes on the configured branch; same-ticket retries retain the first record and timestamp within the pilot process. If the process restarts, the in-memory OAuth ticket/receipt binding expires; don't authenticate and re-submit a pending story until a reviewer checks the queue. No arbitrary repo, branch, or path is taken from the writer. Failed GitHub-mode submissions do not silently fall back to disk. The private destination and GitHub storage should be disclosed before submission in any release enabling this mode.

`node --test tools/private-review-pilot/*.test.mjs` runs mocked tests. No real OAuth, installation token, repo or queue was used in these tests.

GitHub references: [App JWT](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app), [scoped installation token](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app), [repository contents](https://docs.github.com/en/rest/repos/contents).

## Optional public draft PR review (separate destination)

This route is disabled unless `HCU_PUBLIC_DRAFT_PR=enabled`. It never changes the private `/submissions` contract. Post to `/public-pr-submissions` with the same Origin and in-memory writer ticket, JSON `{title,body,language,cover?,publicDisclosureConsent:true}` (the private `consent` key is rejected). Use the writer's separate, affirmative confirmation after clearly naming the public GitHub repository, the public branch and draft PR, and the verified author's public account identifier. Explicitly warn that the title, text and cover may become publicly visible in the branch immediately even if PR creation fails, may be indexed/copied even if deleted later, and should not include private data or unlicensed content. Do not call the public handler via silent fallback from private review. HTTP 201 (or 200 retry) returns `{receipt,status:"public_draft_review",prUrl}` only after the exact open draft PR is verified. **A draft PR in a public repository is not private, and it is not publication to the book.**

The adapter is pinned to repository `human-centered-computing/human-centered-universe` and numeric ID `1356532738`; the base must be `main`. Configure a separate owner-controlled, selected-repository GitHub App installation using `HCU_PUBLIC_APP_ID`, `HCU_PUBLIC_INSTALLATION_ID`, `HCU_PUBLIC_REPOSITORY_ID=1356532738`, and server-secret `HCU_PUBLIC_APP_PEM`. Contents write, Pull requests write and Metadata read only. No new repository; no OAuth user's access token for writes. For each receipt the adapter creates only `hcu-public-intake/<receipt>` from the exact main commit, creates one inert JSON file under `review-intake/` in that branch only, and opens a draft PR. It never invokes update-ref, merge, workflow, release or deployment APIs; matching draft and exact payload are reused on ambiguous retry. Failed final responses can still leave a public branch/file by design. A restart loses the ticket; check GitHub before submitting again after an uncertain result. No automatic cleanup, because that would be another remote mutation and cannot erase copies.

Before enabling, the owner must protect the default branch with server-enforced rules that do not allow this App to bypass them, reserve the intake branch namespace, and audit workflow/event configuration to prove intake branches and draft PRs cannot trigger deployments, privileged workflow jobs or unsafe text evaluation. Broad Contents and Pull Requests permissions by themselves do not enforce this restriction. Only reviewers should decide whether to take a later independent action; this pilot never makes a draft ready or merges it. Provision an approved HTTPS host and OAuth callback separately. A live smoke test must be separately run with consent using only synthetic text and imagery; this draft used no actual GitHub credential, request or write during testing.

[GitHub git references](https://docs.github.com/en/rest/git/refs) · [GitHub pull requests](https://docs.github.com/en/rest/pulls/pulls)
