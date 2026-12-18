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
