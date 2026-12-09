# Security

This repository holds a job-lead collector (no AI calls, no API keys, public data only) and its generated report.

- Report a problem: use GitHub's private vulnerability reporting (Security tab > Report a vulnerability), or nursatech.studio@gmail.com.
- No secrets are stored here. The Actions job uses only the runner's short-lived `GITHUB_TOKEN` (`contents: write`, to commit the report).
- Actions are pinned to commit SHAs; Dependabot proposes updates monthly. A secret scan runs on pull requests that change code or workflows.

## Known notes (SECURITY-RULES.md, nursatech-company)
Updated 2026-12-09.
- Every job runs on GitHub-hosted runners (`runs-on: ubuntu-24.04`). The only schedule is the `incubate` workflow cron, once a day at 00:00 UTC (07:00 WIB).
- Report links come from third-party feeds: only `http(s)` URLs become Markdown links, and `(`, `)` and spaces are percent-encoded; anything else is shown as plain text (OUT-1, closed).
- `permissions: contents: write` is needed by the commit step (`GITHUB_TOKEN` only, never written into `.git/config`); the job has a 10 minute timeout. The secret scan uses `contents: read` and `persist-credentials: false`.
- Repository settings: secret scanning with push protection, Dependabot alerts and security updates, private vulnerability reporting; Actions limited to GitHub-owned actions pinned to a full commit SHA; workflows from outside contributors need approval; default `GITHUB_TOKEN` is read-only; a ruleset on `main` blocks force-pushes and deletion. No secrets, environments, deploy keys or webhooks.
