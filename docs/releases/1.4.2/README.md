# Movie Wishlist v1.4.2

Prepared on **2026-11-29**. The release PR, Netlify's published deployment and annotated
`v1.4.2` tag record the final candidate, production commit and completion after
verification.

## Scope

This release improves using **«Поради носіїв Миколи»** inside the add/edit movie
form. It does not introduce Mykola himself, a new source adapter or physical-media
search. The limited streaming beta and its source-claim boundaries remain.

- **Review only real replacements.** Compare the selected transfer values with
  the current form. Empty fields and exact matches use the direct path; an
  existing medium or URL being replaced opens **«Оновити картку?»**, showing only
  changed fields. Full old/new URL details remain available.
- **Protect the existing link.** A missing or unusable selected URL does not
  clear the form or substitute another address. The user can explicitly choose
  clearing, with a warning. Transfer applies the frozen selected plan and exact
  original URL after authorization.
- **Return calmly to the form.** The pending access check uses the existing
  button area rather than inserting a new conversation row. The dialog fades
  out, the mobile form is revealed, changed fields gain a gradual gold accent,
  and a green reminder appears without expanding the form late in the sequence.
- **Keep focus and control.** The form action receives focus after the visual
  sequence, unless the user has interacted elsewhere. Native neutral focus
  resets do not suppress that handoff, and successful return does not briefly
  refocus a previous text input. Reduced motion and cleanup on close, reset or
  context change remain supported.
- **Clarify the visual hierarchy.** A compact outlined catalogue card with a
  small recommendation star replaces the old character icon. The icon is scaled
  down and the normal outline is more neutral; button dimensions, touch area,
  text contrast and visible keyboard focus are retained. Desktop hover keeps
  the gold text readable.
- **Speak naturally about one service.** For one displayed service with reported
  availability, Mykola uses **«Знайшов фільм на …»**. A mere service mention uses
  cautious wording that does not establish Ukrainian availability. Language,
  conflict and incomplete-data caveats remain conditional; grouping, ranking,
  URL choice and the zero/multiple-service wording are unchanged.

Transfer changes only the local recommended medium and, where applicable, the
URL. It does not press Add/Save, write to Supabase, or transfer access conditions,
source labels, audio or subtitle data into the card. A stale result still needs
review. Current permissions, cancellation, duplicate-click protection and checks
against changed fields/context or late responses remain in force. Returning to
the retained advice does not itself repeat discovery.

The repository also records the owner-approved direct-`develop` workflow in
[`AGENTS.md`](../../../AGENTS.md) and the [Git workflow](../../git-workflow.md).
Promotion to `main` remains the release step. No source adapters, identity rules,
HTTP budgets, ledger contracts, dependencies, database migrations or deployment
configuration are changed by this release scope.

## Candidate and evidence

The functional scope reviewed during preparation is the 13 commits from the
v1.4.1 production baseline
[`50703cc`](https://github.com/hebbiz/movie-wishlist/commit/50703cc7c53a05b223a3072d0ceabc2af2e9efb7)
through
[`e30393f`](https://github.com/hebbiz/movie-wishlist/commit/e30393ff53752a2181b362f98b102149c36810a7).
The release candidate also includes version metadata and these release documents.
Use the final release PR head and production merge commit, not the earlier
functional head, when checking the deployed release.

During development, controlled source/Auth responses and the real local form
were used for Node/browser checks. These cover add/edit, replacements and no-ops,
retained/cleared URLs, freshness, cancellation, access loss, exact-link transfer,
focus, mobile/desktop geometry, keyboard input and reduced motion. These are
fixture tests, not live-source or shared-database validation. The release PR
records the actual candidate commands, counts, skips, Preview and production
checks; earlier successful builds do not establish those later results.

The owner confirmed the transfer focus and animation on develop using an
**iPhone Air / Safari**. The final smaller-icon/neutral-outline refinement had
only local browser-emulation validation at preparation time. This is not a new
physical-device or production confirmation of the final candidate. A successful
static/unauthenticated production smoke check must not be described as a live
advice search, authenticated transfer or card Save.

## Known limits and deferred work

- Availability, Ukrainian audio and subtitles are **source claims**, not
  entitlement, guaranteed current availability or independently verified tracks
  of an individual offer. They must not be copied between unconfirmed offers.
- An earlier production report showed `Commit: unknown`. This release scope
  does not change production build-stamp configuration; the actual published
  commit must be checked through Netlify, and a diagnostic report must be
  assessed on its own evidence.
- Full recovery verification remains **`verified:false`** because of unresolved
  GraphQL and extension ACL/schema differences. Matching data or M4 comparisons
  do not prove complete database or Supabase-project recovery. Storage object
  bytes, secrets, role passwords and external service configuration are outside
  the confirmed recovery scope. See the [recovery playbook](../../recovery-playbook.md).
- Advice Room access policy remains a separate follow-up. Its rights are distinct
  from the personal streaming-advice flag and normal card editing permissions.
- Physical-media search remains deferred. Its decisions, owner-reported pilot
  results, limitations and historical recovery references remain in the
  [handoff](../../m4-physical-media-handoff.md).
- The six former `assets/` and four flat `shared/` ESM forwarders remain. Removal
  requires the existing waiting period, dependency review and old-tab assessment;
  elapsed time alone cannot establish that no old tabs remain.

## Release completion

Follow the [release workflow](../../git-workflow.md#release-completion): verify
the final candidate and Preview, then promote through `develop` → `main` using
the owner's explicit release authorization. Confirm the ready, published
production commit and available smoke checks before creating the annotated
`v1.4.2` tag. Record outcomes and limits in the release PR/release record, and
synchronize `develop` with final `main` by fast-forward only when safe.

These release notes do not authorize production database, recovery, secret,
permission or configuration changes. No such operation is required by this scope.
