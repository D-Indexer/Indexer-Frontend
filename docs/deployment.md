# Deployment, promotion and rollback

The release pipeline (`.github/workflows/deploy.yml`) builds the frontend **once** per release tag,
attests its provenance, deploys that artifact to `staging`, gates promotion on smoke E2E plus a
manual approval, and promotes the **identical artifact digest** to `production`.

## Pipeline

1. `build` — checks out the release tag, runs `npm ci && npm run build`, computes the artifact
   digest (`sha256sum dist/index.html`), attests provenance with `actions/attest-build-provenance`,
   and uploads `indexer-frontend-dist`.
2. `staging` — downloads the artifact, verifies its digest matches the build, deploys via
   `STAGING_DEPLOY_HOOK`, and runs the `@smoke` Playwright suite against `STAGING_URL`.
3. `production` — requires manual approval (the `production` GitHub Environment must have required
   reviewers configured), re-verifies the digest matches staging, deploys via
   `PRODUCTION_DEPLOY_HOOK`, and records the deployed digest/CID in `deployments.json`, exposed at
   `/version.json`.

## Required configuration

| Name | Kind | Purpose |
| --- | --- | --- |
| `STAGING_URL` / `PRODUCTION_URL` | repo variable | Environment URLs for smoke tests and links. |
| `STAGING_DEPLOY_HOOK` / `PRODUCTION_DEPLOY_HOOK` | secret | Deploy webhooks for each environment. |
| `PRODUCTION_CID` | repo variable | IPFS CID of the promoted artifact (optional). |
| `staging` / `production` environments | GitHub Environments | `production` must require reviewers for the approval gate. |

## Rollback

To roll back production to a previous release:

1. Find the last known-good entry in `deployments.json` (or the release notes CID).
2. Re-run the `Deploy` workflow with `workflow_dispatch` and the previous tag as input. The same
   build → staging → approval → production path runs, so the rolled-back artifact is attested and
   digest-verified.
3. Confirm `/version.json` reports the rolled-back digest/CID.

Rollback is exercised once per release train by dispatching the workflow with the previous tag and
verifying `/version.json` matches the expected digest.
