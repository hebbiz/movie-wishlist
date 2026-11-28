# Movie Wishlist v1.4.1

**Preparation only:** this document does not establish a release date, a final
release commit, production deployment, tag or GitHub Release. Record those only
after the corresponding operations are confirmed.

## Scope

This maintenance candidate reorganizes media-advice frontend and shared/server
modules ([#245](https://github.com/hebbiz/movie-wishlist/pull/245),
[#246](https://github.com/hebbiz/movie-wishlist/pull/246)), diagnostics
([#247](https://github.com/hebbiz/movie-wishlist/pull/247)) and test locations
([#248](https://github.com/hebbiz/movie-wishlist/pull/248)). It records the
November 15 backup and isolated recovery evidence
([#249](https://github.com/hebbiz/movie-wishlist/pull/249),
[#250](https://github.com/hebbiz/movie-wishlist/pull/250)). These are maintenance
and operational changes, not a new physical-media search feature.

The build retains six generated forwarders at the previous `assets/` paths and
four at the former flat `shared/` paths for older documents. Their removal is a
separate decision: wait at least 30 calendar days after the actual published
production deploy and then assess dependencies and old open tabs. A time limit
alone cannot guarantee that no old tab is still open.

## Evidence and limitations

The encrypted November 15 logical checkpoint passed persisted-key readback and
archive integrity checks. An isolated restore passed captured data checks and
the 79-object M4 comparison. The full verifier remained **`verified:false`**:
GraphQL schema USAGE loss was observed, and 51 extension ACL-header differences
have unresolved impact. This is not proof of complete project recovery. Storage
object bytes, passwords, secrets and external service configuration are outside
the backup scope. The wrapped key depends on the current Windows profile/machine.
See the [recovery playbook](../../recovery-playbook.md) and #250 for boundaries.

Prior PR-level preview and fixture results apply to their exact tested commits;
they do not by themselves prove the final candidate, actual live services,
production database state or arbitrary old-browser/CDN scenarios. Verify the
final candidate and its preview before making a production decision.

## Release completion

Follow the [Git workflow](../../git-workflow.md): review and merge the preparation
PR into `develop`, verify the resulting candidate, then separately authorize
promotion into `main`. Confirm the actual production deploy before tagging and
publishing release notes; synchronize `develop` afterwards. No database migration,
restore, production deploy or branch deletion is authorized by this document.

After release, review all non-`main`/non-`develop` branches for unique work,
open PRs, pinned history and GitHub/Netlify or other dependencies. Delete only
those confirmed safe; preserve the two long-lived branches. Branch deletion is
separate from the later compatibility-forwarder assessment.
