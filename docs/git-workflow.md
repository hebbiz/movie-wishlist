# Git workflow

Current owner-approved workflow, effective **2026-11-28**, for subsequent
milestones. Dated baseline, release and operation records retain the procedures
used at that time; they do not override this current workflow.

## Long-lived branches

- `main` is the production/release branch.
- `develop` is the sole working and integration branch for subsequent milestones.

Develop, validate, commit and push directly on `develop`. Do not create feature,
task or milestone branches by default. A separate task branch may be created
only after a new, explicit owner instruction for that task. Release-preparation
documentation and version changes also belong on `develop`.

The repository does not define Netlify branch-deploy settings. Confirm any
automatic deploy or preview mapping in Netlify instead of inferring it from
these branch roles.

Do not force-push either branch, rewrite shared history, or move release tags.

## Starting work

1. Read the repository's [Codex instructions](../AGENTS.md) and any applicable
   directory instructions. Verify that `origin` is `hebbiz/movie-wishlist`.
2. Fetch current remote refs and inspect local changes before switching or
   updating the checkout. Do not assume local `develop` is current.
3. Use the existing `develop` branch and update it only by fast-forward. If it
   is checked out elsewhere, use that checkout rather than forcing a switch.
4. Preserve unrelated staged, tracked, untracked and ignored files. Stage only
   intended changes. Do not automatically stash, reset or clean another task's
   work; stop and explain if it overlaps or otherwise blocks safe progress.
5. Inspect divergence instead of discarding local commits or rewriting history.

After confirming that switching and updating will preserve local work:

```text
git remote -v
git fetch --no-tags origin
git status --short --branch
git switch develop
git merge --ff-only origin/develop
```

## Review path

1. Implement a focused change on `develop` and run checks appropriate to its
   scope; see the [build and test commands](../README.md#build-and-test-commands).
   A documented command does not authorize SQL execution, real-source requests
   or other separately controlled operations.
2. Review the working and staged diffs, including `git diff --check`. Keep each
   commit limited to one reviewable concern and exclude unrelated local work.
3. Commit and push directly to `develop`, without force. An ordinary task does
   not require a PR into `develop`.
4. Verify the corresponding Netlify **develop branch deploy for the pushed
   commit**, not an older successful deploy. Each push may trigger it. Check
   build status and relevant resources/behavior according to the change; state
   any unavailable checks and distinguish fixtures from live verification.
5. Report the commit, scope, checks, deploy result and remaining limitations.

```text
git diff --check
git diff --cached
git commit -m "Describe the focused change"
git push origin develop
```

Stage the intended paths explicitly before committing. If a normal push is
rejected because `develop` moved, fetch and inspect the new commits; do not
force-push, reset or rebase shared history. A successful branch build is not
proof of production readiness, source access or database isolation.

## Release completion

Promotion to production is a separate release operation:

1. Prepare the version, release notes and candidate on `develop`. Inspect the
   complete diff against current `origin/main`, not just the last task.
2. Open a release PR **`develop` → `main`**. Validate the candidate through the
   configured develop/Preview deployment path and the required release checks;
   verify separately authorized Supabase operations against their actual target.
3. Obtain separate owner approval **before merging into `main` or causing a
   production deploy**. This includes the automatic production deploy that a
   Git-integrated merge may trigger. A push to `develop` or opening the release
   PR is not that approval.
4. After approval, merge without rewriting history and confirm that the ready,
   published production deploy matches the final `main` commit.
5. Only when authorized, create the annotated version tag on that verified
   release commit and publish the prepared GitHub Release. Never move an
   existing release tag or assume a publication date.
6. Fetch again and synchronize `develop` with final `main` by fast-forward only
   if `develop` has no commits absent from `main`. Verify the final refs/trees.
   If new development makes fast-forward impossible, stop for an owner decision;
   do not reset, rebase or force-push either shared branch.

The final release commit and tag are recorded only after these operations; they
must not be guessed in the release candidate.

## Database and infrastructure changes

- A migration file in Git is not proof that SQL was applied.
- Separate Netlify frontend deploys or environment contexts do **not** imply
  separate Supabase databases. Production, develop and Preview frontends may
  point at the same project.
- Before SQL, migrations, Edge Function deployment, data, permission or secret
  changes, or production-configuration changes, verify the actual project,
  environment and operation scope and obtain the corresponding authorization.
  A normal development task or frontend push does not authorize these actions.
- Record Supabase migration/Edge Function deployment separately from frontend
  deployment.
- Never place service-role keys, VAPID private keys, Vault values or other
  secrets in commits, PR descriptions or release notes.

## Historical records

Earlier releases used task branches and preparation PRs into `develop`. Preserve
those dated facts, pinned Git SHA/path references and release archives, including
the [v1.3.1 baseline](baselines/v1.3.1.md). They are evidence of earlier work,
not instructions to recreate task branches for a new milestone. References to
future separate cleanup work now mean a separately scoped change on `develop`
unless the owner explicitly instructs otherwise; existing waiting periods,
dependency checks and approval boundaries still apply.

## Rollback

Prefer a normal revert commit for a released Git change. Do not use force push
or history rewriting as rollback. Prepare and validate the revert on `develop`;
production promotion still follows the separately approved release path.
Database rollback must be designed against
the actual environment state and must not be inferred from repository files.
