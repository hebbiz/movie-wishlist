# Changelog

This file records user-visible and operational changes to Movie Wishlist. The
v1.3.1 section is derived from the repository diff between `v1.3.0` and the
reviewed production baseline.

## [1.4.5]

Prepared on **2026-12-06**. The release PR records the exact candidate and checks.
This preparation date is not a publication timestamp; promotion, the annotated
tag and GitHub Release require a separate owner-approved release step.

### Fixed

- Confirm an alternative localized Kinobaza film heading through a matching
  trusted IMDb/TMDb ID from its own unambiguous `Movie.sameAs`, the exact original
  title and primary year. Conflicting IDs, unowned IDs, malformed or ambiguous
  metadata and proven person conflicts remain blocked. Insufficient evidence
  retains the existing director-proof/unresolved path; no film-specific rule
  or director-name exception is added.
- Recognize the explicit **«режисерка»** role in the existing scoped person
  profile paragraph. The role and a matching native alias do not independently
  prove the person's identity; person-ID/birthday checks remain separate.
- Preserve the distinct confirmation reason and skipped director gates in
  protected diagnostics. A confirmed card can supply its own language blocks
  without merging evidence from rejected cards or unrelated offers.

### Evidence and boundaries

- The owner confirmed The Jane Austen Book Club on develop: Kinobaza card
  confirmation and reported Ukrainian subtitles for Apple TV and Netflix.
  The Lego Movie 2, The Fate of the Furious and Kong: Skull Island had comparable
  results in the owner's smoke checks. This is limited manual evidence, not
  full regression coverage or independent verification of platform tracks.
- Exact selected URLs, grouping/ranking, access, request budgets, no automatic
  retry and local-only transfer/ordinary Save are unchanged. Dependencies,
  database objects, configuration, form design and all ten ESM forwarders remain.
- Availability and languages remain source claims. Existing recovery and
  operational limitations are retained in the
  [patch scope, evidence and known limits](docs/releases/1.4.5/README.md).

## [1.4.4]

Prepared on **2026-12-02**. The release PR records the exact candidate and its
checks. Production publication, the annotated tag and GitHub Release follow a
separate owner-approved release step; this date is not a publication timestamp.

### Changed

- Replace the full-width **«Поради Миколи»** form button with a compact,
  right-aligned **«поради Миколи»** text action below the URL field. Keep a
  44 px touch target, muted gold styling and visible Tab/Shift+Tab focus.
- Use the owner's stylized vector icon as a direct SVG path without a mask or
  raster image, retaining its proportions and decorative accessibility role.
- Return from **«← До картки»** or Escape without a focus flash on the advice
  action, forced heading focus or a page-scroll jump. Direct and confirmed
  transfers preserve the smooth reveal, changed-field accent, hint and final
  Add/Save focus unless the user has taken control.

### Boundaries

- Exact selected URLs, replacement review, authorization, stale-result review,
  retained-link protection and ordinary Save remain unchanged. Transfer edits
  only the local form and does not save automatically.
- Sources, identity rules, access, request budgets, dependencies, database
  objects and configuration are unchanged. All ten ESM forwarders remain.
- Owner acceptance on develop is separate from controlled browser tests and
  does not establish a new production or all-source validation.
- [Patch scope, evidence and known limits](docs/releases/1.4.4/README.md).

### Fixed

- Cancel an old pending transfer before reopening a natively closed advice
  dialog. Delayed close-event handling can no longer let its authorization or
  fade apply stale values after the dialog has reopened. This narrow addition
  was approved separately after release-candidate testing exposed the race.

## [1.4.3]

Prepared on **2026-11-29**. Final candidate checks, the published production
commit, annotated tag and Release are recorded by the release workflow; this
preparation date is not a publication timestamp.

### Changed

- Align the **«Поради Миколи»** button with the site's muted gold group accents:
  a subtle warm background, a restrained gold border and matching text/icon
  color. Normal, fine-pointer hover and touch-hover states retain readable
  contrast beside the primary Add/Save action.
- Use **15 px / 600** typography with the same font family as adjacent form
  buttons. Reduce the catalogue-card drawing by a further **6%**, keeping its
  proportions, layout slot and spacing.

### Boundaries

- Button dimensions, the 44 px touch target, visible keyboard focus and the
  transfer/Save behavior remain unchanged. Search/source rules, permissions,
  request budgets, dependencies, database objects and configuration are unchanged.
- Existing source-claim, recovery, Advice Room and deferred physical-media
  limitations remain; all ten compatibility forwarders are retained.
- [Patch scope, evidence and known limits](docs/releases/1.4.3/README.md).

## [1.4.2]

Prepared on **2026-11-29**. The release PR, verified production deploy and
annotated tag record completion after the corresponding checks; this preparation
date is not a claim about publication time.

Earlier entries retain their preparation wording. The completed v1.4.1 release
is recorded in its [published Release](https://github.com/hebbiz/movie-wishlist/releases/tag/v1.4.1).

### Changed

- Compare the actual transfer values with the current movie form. Additions and
  exact no-ops no longer require replacement confirmation; existing values get
  a compact **«Оновити картку?»** review showing only changed fields and full URL
  details when relevant.
- Keep an existing URL by default when the selected advice has no usable new
  link. Clearing remains an explicit choice with a warning. The chosen transfer
  plan and exact URL stay fixed across the authorization check.
- Keep the advice dialog stable while access is checked, then return smoothly
  to the form. Changed fields receive a gradual gold accent and a persistent
  reminder to save; focus moves to the form action unless the user has taken
  control. Reduced motion, cancellation and context-change guards remain.
- Add a compact catalogue-card icon and a quieter secondary button style while
  retaining the button's touch area and visible keyboard focus.
- Use a natural introduction for one displayed service, with cautious wording
  when availability is not established. Existing language/conflict caveats,
  grouping and zero/multiple-service behavior remain.
- Record direct work on `develop` in the Git workflow and root Codex rules;
  promotion to `main` remains a separately authorized release operation.

### Boundaries

- Transfer changes only the local recommended-medium and URL fields. Ordinary
  Add/Save remains separate; access checks, stale-result review and exact-link
  protection are retained.
- Source claims are not viewing entitlement or guaranteed availability/tracks.
  Source adapters, identity gates, request budgets, database objects and
  deployment configuration are unchanged by this release scope.
- Physical-media search remains deferred, and all ten compatibility forwarders
  remain. Existing recovery and Advice Room follow-ups are not resolved by these
  UX changes.
- [Release scope, evidence and known limits](docs/releases/1.4.2/README.md).

## [1.4.1] — prepared, not released

### Changed

- Organized media-advice browser modules, shared policies and server-only
  identity rules by ownership. Six former `assets/` module URLs and four former
  flat `shared/` URLs remain as generated compatibility forwarders.
- Organized diagnostic tools and consolidated build and recovery tests under
  `test/`. Historical operator paths and Git references remain historical.
- Recorded the November 15 encrypted logical checkpoint, isolated restore and
  retained recovery evidence in the [playbook](docs/recovery-playbook.md).

### Boundaries

- The isolated restore's data and M4 checks passed; full verification remains
  **`verified:false`** because of GraphQL and extension ACL/schema differences.
  Storage object bytes, secrets and external service configuration are excluded.
- No physical-media search is included. The compatibility forwarders require a
  separate assessment after at least 30 calendar days from actual production
  publication, including dependencies and the risk to old open tabs.
- [Release preparation and validation boundaries](docs/releases/1.4.1/README.md).

## [1.4.0]

Prepared on **2026-11-11**. At that time, the versioned tag and GitHub Release
had not yet been created, and no publication date was recorded. The limited
streaming beta was already in production following
[#234](https://github.com/hebbiz/movie-wishlist/pull/234); this documentation and
version-metadata PR does not deploy it again.

### Added

- Added **«Поради носіїв Миколи»** in limited beta: discovery of digital offers
  in the Ukrainian context, source-reported Ukrainian audio/subtitle information,
  service/link selection and previewed transfer of the exact selected URL to a
  movie card. Ordinary Save and existing editing rights remain separate.
- Mykola himself and his other movie-selection/recommendation flows predate
  this release; v1.4.0 does not introduce them for the first time.

### Scope and evidence

- Availability and language information represents source claims, not viewing
  entitlement, guaranteed availability or independently verified tracks for an
  individual offer. Language/access conditions do not transfer automatically
  between unconfirmed offers.
- The owner confirmed the production **«Форсаж 6» / Fast & Furious 6** flow:
  advice, link transfer, card Save and the link's presence on reopening edit.
  This is not an independent or exhaustive source/device/scenario test.
- Physical-media search is deferred. The pilot's decisions, reported results
  and evidence limits remain in [the handoff](docs/m4-physical-media-handoff.md).

### Known limits and follow-up candidates

- Production diagnostics show `Commit: unknown`; the source merge is not a
  runtime-commit attestation from that report.
- Full restore verification remains `verified:false` due to ACL/schema
  differences. Matching M4 comparisons do not establish complete recovery.
- Advice Room access policy requires separate work, not a change made by this
  release-preparation PR.
- Technical debt may be considered for a later release, tentatively 1.4.1;
  no scope or delivery date is committed.
- Release notes: [docs/releases/1.4.0/README.md](docs/releases/1.4.0/README.md).

## [1.3.1] - 2026-10-17

### Added

- Added **Add to another group** as a second movie-card menu action after
  **Mark as watched**. The existing group picker is reused and groups that
  already contain the movie are not selectable.
- Added controlled metadata copying when the current user owns both the source
  and target groups. The target receives the source status, recommended medium,
  owned medium and purchase URL; a watched source becomes a wishlist target.
  Existing target records are never overwritten. Other writable combinations
  use the existing plain wishlist-add path without copying source metadata.
- Added owner-only group renaming through the existing group form. The current
  group type is displayed but disabled, and the `rename_owned_group` RPC updates
  only the trimmed non-empty name after checking owner membership.

### Changed

- Refined the recommendation rating control for narrow phones and larger mobile
  layouts. Labels remain on one line, the low label has a shorter narrow-screen
  form, and the label for rating 8 stays anchored at 36% across breakpoints.
- Added a restrained cinematic light treatment to the rating aperture, thumb
  and labels. The interpolation uses the Movie Wishlist red, gold and green
  status palette while preserving the dark visual hierarchy.

### Fixed

- Removed automatic focus and text selection when opening group editing. Mobile
  browsers now complete the form transition before the user explicitly opens
  the keyboard, matching the stable create-group flow.
- Corrected purchased-medium presentation in the movie edit form and purchase
  link label as part of the cross-group metadata flow.

### Database artifacts

- Added `015_copy_movie_between_owned_groups.sql`.
- Added `016_rename_owned_group.sql`.

The files are part of the repository history. Their presence alone is not
evidence that either migration has been applied in a specific Supabase project.

### Validation evidence

- The owner confirmed that the post-v1.3.0 changes were published and validated
  through real production use.
- This is owner-confirmed production validation, not an independent production
  smoke test or an independent verification of the deployed commit/migration
  ledger.

## [1.3.0] - 2026-09-27

- Introduced the global user-scoped Social Advice catalogue, shared social
  eligibility with Mykola, persistent discovery/unread state and Social Advice
  push handling.
- Full archived notes: [`docs/releases/1.3/README.md`](docs/releases/1.3/README.md).
