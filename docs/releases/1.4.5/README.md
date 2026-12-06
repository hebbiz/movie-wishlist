# Movie Wishlist v1.4.5

Prepared on **2026-12-06**. The release PR records the exact candidate and its
checks. After separately authorized promotion, the verified published deploy,
annotated tag and GitHub Release record the final production commit and time.
The preparation date does not establish publication time.

## Scope

This patch fixes Kinobaza identity refusals caused by a different localized
film title. It extends the existing streaming-media advice beta, not Mykola's
other recommendation flows, source coverage or platform verification.

- **Owned film identity.** An admitted alternative Cyrillic heading can be
  confirmed through a matching trusted IMDb or TMDb film ID from the unique
  owned `Movie.sameAs`, an independently scoped exact original title and the
  primary film year. The route needs no additional director-profile check.
  Canonical/ID conflicts, malformed IDs, ambiguous metadata/director fields
  and remembered proven person-ID/birthday conflicts retain priority.
- **Conservative fallback.** Labelled IDs alone, incomplete optional JSON,
  missing identity evidence, different years and the existing Roman/glyph
  bridges do not gain this route. Existing director proof or unresolved/refusal
  behavior remains. There is no exception for a film, URL or director name.
- **Scoped feminine role.** The person-profile parser recognizes both exact
  role tokens `режисер` and `режисерка` in the existing unique `Ролі:` paragraph.
  Native alias agreement only connects the film pointer to that profile;
  independent person identity and conflict checks remain required.
- **Truthful diagnostics.** The protected report identifies the new
  `owned-id-original-year-translation` strategy and
  `explicit-owned-id-original-year-translation-match` reason. It retains a
  nonmatching local alias and marks unused director gates `not-evaluated`,
  rather than claiming person proof. Rejected cards cannot supply language
  blocks to the result.

Availability, Ukrainian audio and subtitles remain **source claims**, not
viewing entitlement or verified tracks of a specific platform offer. Language
blocks keep their source, provider and exact-link scope. Grouping/ranking,
chosen URL spelling, preview, local transfer, ordinary Save, access, budgets,
ledger contracts and no automatic retries are unchanged. The patch changes no
form design, dependency, database object, migration or deployment configuration;
all ten ESM compatibility forwarders remain.

## Candidate and evidence

The checked production baseline is v1.4.4 at
[`3c9ce26`](https://github.com/hebbiz/movie-wishlist/commit/3c9ce265919fa6d95d63e74b8953060ded6128ca).
The product scope consists of
[`20008c5`](https://github.com/hebbiz/movie-wishlist/commit/20008c51619e4e1b90153ad1ae041320203c1ff5);
the release-preparation commit changes only version metadata and documentation.
The release PR must identify its final candidate SHA and complete diff to main;
no final merge SHA is assumed here.

**Owner-reported develop smoke.** The Jane Austen Book Club (2007), IMDb
`tt0866437`, was confirmed despite «Життя за Джейн Остін» versus Kinobaza's
«Життя по Джейн Остін»; Apple TV and Netflix subtitle claims were read. The
owner also checked The Lego Movie 2, The Fate of the Furious and Kong: Skull
Island and reported comparable results. This is limited manual smoke, not
independent platform-track verification, a new production check or proof of
all source/failure scenarios. No physical device/browser is inferred from it.

**Earlier development evidence, separate from the release candidate.** At the
product commit, 753 controlled checks passed in a clean tracked-file copy;
the initial boundary check in the working copy failed because of unrelated
untracked `research/` remnants, which were preserved. Nine intercepted browser
checks passed at 375/1280 px in Edge/Chromium. The controlled suite included
local database-contract tests; the release-preparation task does not rerun SQL.

Two explicit Kinobaza GETs on 2026-12-06 read the current film card and its
linked profile, with no retries/redirects. Replaying the same saved bytes before
and after the fix reproduced both refusals and then extracted Apple TV/Netflix
subtitle claims. The English director alias was controlled input, not a live
TMDb person response. No TMDb, MOTN, Tavily, Apple or Netflix request was made.
See the [dated source observation and rule boundaries](../../m4-media-advice.md#alternate-localized-titles-and-scoped-director-roles--2026-12-06).

**Fresh candidate validation.** Record exact commands/results, skips, develop
deploy and Preview in the release PR. Keep controlled fixtures/browser emulation
separate from current-source observations and owner smoke. This preparation
performs no new live film search, shared-database access, SQL, backup or restore.

## Known limits and completion

- No authenticated full discovery on Preview or independent physical
  iPhone/Safari run is claimed by the automated evidence. A ready build and four
  Functions do not establish source credentials or live-search correctness.
- The inherited production `Commit: unknown` report limitation remains; verify
  the published commit separately through Git and Netlify.
- Full recovery remains **`verified:false`**: GraphQL schema-USAGE loss and
  extensions ACL/schema discrepancies have unresolved impact. Storage object
  bytes, secrets, role passwords and external service configuration are outside
  confirmed recovery; see the [recovery playbook](../../recovery-playbook.md).
- Advice Room access policy remains separate follow-up. Physical-media search
  remains deferred; decisions and evidence are retained in the
  [handoff](../../m4-physical-media-handoff.md).
- The [forwarder retirement plan](../../m4-runtime-separation.md#forwarder-retirement-plan--2026-11-14)
  remains separate; elapsed time alone does not prove old tabs are gone.

Follow the [release workflow](../../git-workflow.md#release-completion): validate
the exact candidate and deploy, then obtain **separate owner approval before
merging into main or causing production deployment**. Verify the published
production commit before separately authorized tag/Release publication. This
preparation does not authorize production, SQL, permissions, secrets or
configuration changes.
