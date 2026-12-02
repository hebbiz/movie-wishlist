# Movie Wishlist v1.4.4

Prepared on **2026-12-02**. The release PR, verified published Netlify deploy,
annotated `v1.4.4` tag and GitHub Release record the final candidate, production
commit and completion. The preparation date does not establish publication time.

## Scope

This patch makes **«поради Миколи»** a compact action in the add/edit movie form
and improves returning from its dialog. It builds on the existing streaming beta
and transfer flow; it does not introduce Mykola, new sources or new search rules.

- **Compact, aligned action.** The lowercase label sits immediately below the
  purchase/recommended-link input, aligned to its right edge. The action uses
  13 px text, muted gold and a transparent background without a border, while
  retaining a 44 px touch target and visible keyboard focus.
- **Direct vector icon.** The owner's supplied SVG is rendered as a direct
  vector path in a 15×13 px slot, without an SVG mask or raster image. Artwork,
  proportions and the accepted compact design remain unchanged by the focus fix.
- **Neutral return.** **«← До картки»** and Escape do not briefly focus the
  advice action or movie-card heading. The dialog's native return target is the
  neutral document body; closing does not open a text-input keyboard or introduce
  a separate scroll jump. Tab/Shift+Tab still reach the action with visible focus,
  and keyboard activation still opens the dialog.
- **Preserved transfer sequence.** Direct transfer and confirmed replacement
  avoid intermediate action/heading focus. The agreed dialog fade, calm card
  reveal, changed-field accent and reminder remain. The current **«Додати»** or
  **«Зберегти зміни»** action receives final focus unless the user has interacted
  elsewhere; reduced motion and cancellation/context guards remain supported.
- **Safe immediate reopening.** Reopening a natively closed dialog cancels its
  prior transfer synchronously, before the new access check. A delayed close
  event cannot let the previous authorization/fade apply stale values later.
  A new explicit choice still works from the cached result without discovery.

Transfer still changes only the permitted local form fields and preserves the
exact selected URL. It never performs Save automatically, writes to Supabase or
repeats discovery. Selection, replacement confirmation, existing-link protection,
freshness and access checks are unchanged. Source, access and language metadata
are not transferred into the card.

This patch changes no source adapter, identity rule, URL grouping/ranking, HTTP
budget, ledger contract, dependency, database migration or deployment configuration.
All ten ESM compatibility forwarders remain.

## Candidate and evidence

The owner-accepted UI scope after the v1.4.3 production baseline
[`1bf4ea3`](https://github.com/hebbiz/movie-wishlist/commit/1bf4ea3d1c46db65728c0a8489623ac70054e84f)
comprises these four commits:

- [`fc28984`](https://github.com/hebbiz/movie-wishlist/commit/fc289848368d4ba7b1c6efa0ec0c6a616129a5d5): compact inline action and supplied artwork.
- [`0e0d62a`](https://github.com/hebbiz/movie-wishlist/commit/0e0d62a82d51eb05683ac45563f7a0bca230a8eb): direct SVG rendering without a mask.
- [`fcd00c1`](https://github.com/hebbiz/movie-wishlist/commit/fcd00c19cbf7be8ca9a1601849f8c66e4edbc7aa): prevent native return-focus flash on the advice action.
- [`5338830`](https://github.com/hebbiz/movie-wishlist/commit/5338830af26227128d3497580bbc5b46dfbeda73): final neutral return without visible heading focus.

A fresh release-candidate check subsequently exposed a native-close/immediate-
reopen race in that accepted source. The owner separately approved the narrow
synchronous-cancellation fix and a deterministic regression test. The release
PR identifies this extra fix commit separately from the four accepted UI commits
and retains the original failed check alongside the final candidate results.

The owner accepted the final appearance and reported both return flows working
on develop at `5338830`. Development checks at that accepted UI head recorded
**230 passing checks**. These are historical results, not fresh validation of the
version/documentation candidate. The release PR must record the exact candidate
commands, results, skips, Preview and any subsequent production evidence.

Automated browser evidence uses local Edge/Chromium with authored source/Auth
responses and blocked external requests. It covers 375, 420 and 1280 px viewports,
touch/keyboard, reduced motion, focus-event traces, exact-link transfer and user
focus ownership. This is browser emulation, not an independent physical
iPhone/Safari check or live-source/shared-database validation. Owner-reported
acceptance and automated evidence must be described separately.

## Known limits and completion

- Availability, Ukrainian audio and subtitles remain source claims, not viewing
  entitlement or independently verified properties of a particular offer.
- The inherited production **`Commit: unknown`** diagnostic limitation is
  unchanged; attest the published commit through Netlify and Git.
- Full recovery remains **`verified:false`** because of GraphQL/extensions
  ACL/schema discrepancies with unresolved impact. Storage object bytes, secrets,
  role passwords and external service configuration are outside confirmed
  recovery; see the [recovery playbook](../../recovery-playbook.md).
- Advice Room access policy remains separate follow-up. Physical-media search
  remains deferred; its decisions and evidence are preserved in the
  [handoff](../../m4-physical-media-handoff.md).
- The six former `assets/` and four flat `shared/` ESM forwarders remain. Their
  [retirement plan](../../m4-runtime-separation.md#forwarder-retirement-plan--2026-11-14)
  requires a separate review of dependencies and old-tab risk; elapsed time alone
  does not prove that old tabs are gone.

Follow the [release workflow](../../git-workflow.md#release-completion): validate
the exact candidate and Preview, then obtain **separate owner approval before
merge into `main` or production deployment**. After authorized promotion, verify
the published production commit before creating its annotated tag and Release.
Do not infer release authorization from develop testing or guess a publication
date or final merge SHA. This scope requires no production database, permission,
secret or configuration operation.
