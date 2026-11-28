# Codex working rules

Follow [the current Git workflow](docs/git-workflow.md). Owner decision effective
2026-11-28:

- Work, validate, commit and push directly on `develop`. Create no feature,
  task or milestone branch, or routine PR into `develop`, unless the owner
  explicitly instructs otherwise for a later task.
- Before editing, verify `origin`, current `origin/develop`, applicable
  instructions and local changes. Update the existing checkout by fast-forward
  only. Preserve unrelated work; stop if it prevents safe progress.
- Keep commits focused and stage only intended files. Use normal pushes;
  never force-push, rewrite shared history or move release tags.
- Run [scope-appropriate checks](README.md#build-and-test-commands) and inspect
  the Netlify develop branch deploy for the exact pushed commit. Report failures,
  skips and limits; do not treat a build as a live-search or production check.
- `main` is production/release only. Promotion uses a `develop` → `main` release
  PR, candidate validation and separate owner approval before merge/production
  deployment. Do not infer that approval from ordinary develop work.
- Verify the actual target and authorization before SQL, migrations, Edge
  Functions, data, permissions, secrets or production-configuration operations.
  A separate frontend deploy does not establish a separate Supabase database;
  a file in Git does not prove it was applied.
- Keep credentials, secret values and private backup/user data out of Git,
  reports and logs. Preserve dated records and intentional historical Git pins;
  their old task-branch instructions are not the current default.
