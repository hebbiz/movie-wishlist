# Movie Wishlist v1.4.3

Prepared on **2026-11-29**. The release PR, verified published Netlify deploy,
annotated `v1.4.3` tag and GitHub Release record the final candidate, production
commit and completion. Preparation dates do not establish publication time.

## Scope

This patch polishes the **«Поради Миколи»** button in the add/edit movie form.
It builds on the [v1.4.2 transfer UX](../1.4.2/README.md), rather than introducing
new advice sources or changing how advice is selected or saved.

- **Muted gold accents.** Normal text and icon use `rgba(214, 178, 94, 0.8)`,
  with a background alpha of `0.04`. Border alpha is `0.50`, the small adjustment
  from the proposed `0.45` needed to retain at least 3:1 boundary contrast on the
  actual card. Fine-pointer hover uses background `0.09` and border `0.55`;
  touch-hover keeps the normal background.
- **Consistent typography.** Text is **15 px / 600**, using the same font family
  as the neighboring Add/Save button instead of inheriting the page's 16 px text.
- **Smaller drawing, stable target.** The icon is a further **6%** smaller
  (`scale(.88)` → `scale(.8272)`). Its proportions, `24×22` layout slot and
  `6px` spacing remain; the catalogue card and recommendation star are retained.

The button stays secondary beside **«Додати» / «Зберегти зміни»**. Its dimensions,
44 px touch target, visible keyboard focus and reduced-motion
behavior remain. The transfer sequence, exact selected URL, permissions,
replacement confirmation, existing-link protection, cancellation and context
guards are unchanged. Transfer still edits only the local form; ordinary Save
is separate and is never triggered automatically.

No source adapter, identity rule, URL grouping/ranking, access model, HTTP budget,
ledger contract, dependency, database migration or deployment configuration is
changed by this patch. All ten ESM compatibility forwarders remain.

## Candidate and evidence

The agreed functional scope is the two commits after the v1.4.2 production
baseline [`b648a9e`](https://github.com/hebbiz/movie-wishlist/commit/b648a9e2dea7478594c9713e352b11f02edacba5):

- [`a7901f2`](https://github.com/hebbiz/movie-wishlist/commit/a7901f223de030e9e8301b622a3d4af9a972a839): muted gold styling and alpha-aware contrast checks.
- [`ce3bdd7`](https://github.com/hebbiz/movie-wishlist/commit/ce3bdd79bc24dbc6303a13e825056add36c647bf): typography and the further icon reduction.

During development, each refinement recorded **67 local checks, 127 controlled
browser checks and 3 CSS-only visual checks**, all passing without failures or
skips. These historical development results are not a claim that the final
version/documentation candidate has already passed fresh release checks.
The release PR records the actual candidate commands, results, Preview and
production evidence for its exact head and final merge commit.

The local browser evidence uses Edge/Chromium, authored source/Auth responses,
mobile/desktop viewports, keyboard/touch and reduced motion. It covers the real
local transfer form; CSS-only screenshots separately compare normal, hover and
focus states at 375 and 1280 px. Reported text contrast is approximately 5.60:1
normally and 5.18:1 on hover. These checks do not use live cinema sources or
write to the shared database.

The owner accepted the final appearance and authorized production promotion.
This does not imply a new independent physical-iPhone/Safari test or an
authenticated production advice/Save test. An anonymous static/browser smoke
check must be reported separately from those scenarios.

## Known limits and completion

- Availability, Ukrainian audio and subtitles remain source claims, not viewing
  entitlement or independently verified properties of a particular offer.
- The earlier production `Commit: unknown` diagnostic limitation is unchanged;
  attest the actual published commit through Netlify and Git.
- Full recovery remains **`verified:false`** because of GraphQL/extensions
  ACL/schema differences. Storage object bytes, secrets, role passwords and
  external service configuration are outside confirmed recovery; see the
  [recovery playbook](../../recovery-playbook.md).
- Advice Room access policy remains separate follow-up. Physical-media search
  remains deferred, with its decisions and evidence in the
  [handoff](../../m4-physical-media-handoff.md).

Follow the [release workflow](../../git-workflow.md#release-completion): validate
the exact candidate and Preview, merge using the owner's release authorization,
verify the ready published production commit, then create its annotated tag and
publish the Release. Synchronize `develop` with final `main` by fast-forward only
when safe. No production database, permission, secret or configuration operation
is required by this scope.
