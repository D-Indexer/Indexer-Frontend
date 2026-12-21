# Governance: labels-as-code and automated triage

## Labels

`.github/labels.yml` is the source of truth. `.github/workflows/labels.yml` syncs it:

- pull requests: dry-run only (no changes)
- push to `main`: applies labels
- `workflow_dispatch`: applies labels; run it once in a fork to recreate them

## Area labels

`.github/workflows/labeler.yml` applies `area:*` labels to pull requests from the path
mappings in `.github/labeler.yml`.

## Issue triage

Issue forms in `.github/ISSUE_TEMPLATE/` apply `needs-triage` on creation.
`.github/workflows/triage-report.yml` runs weekly and labels open issues with no
response after 72h as `needs-response`.

## Stale pull requests

`.github/workflows/stale.yml` marks pull requests stale after 21 days of inactivity and
closes them 7 days later. `priority:*` labels exempt a PR. Issues are never marked or
closed by this workflow.
