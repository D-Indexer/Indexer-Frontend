# Real Freighter E2E (issue #408)

`e2e/freighter/real-wallet.spec.ts` loads a pinned, checksum-verified Freighter extension into a
persistent Chromium context, onboards it with a CI-secret testnet mnemonic and runs
connect → claim → mint → public page verification against a live testnet deployment.

## Secrets and variables

| Name | Kind | Purpose |
| --- | --- | --- |
| `FREIGHTER_TESTNET_MNEMONIC` | secret | Testnet-only account mnemonic used to script onboarding |
| `FREIGHTER_PASSWORD` | secret | Password set on the throwaway extension profile |
| `E2E_BASE_URL` | variable | Deployed app URL the test drives |
| `E2E_API_URL` | variable | Indexer API URL used for the build |
| `E2E_FOLDER_CONTRACT_ID` | variable | Folder contract id on testnet |

Secrets are only read from repository secrets, which GitHub never exposes to workflows triggered
from fork pull requests; the job additionally skips any PR whose head repository is not this one.
The test itself skips when the secrets are absent, so local runs and fork PRs stay green.

## When it runs

`.github/workflows/e2e-freighter.yml` runs nightly at 02:30 UTC, on `workflow_dispatch`, and on
pull requests that touch `package.json`, `package-lock.json` or `e2e/freighter/**` (i.e. Freighter
dependency updates).

## Updating the pinned extension

1. Download the CRX for the new Freighter version from the Chrome Web Store (the URL template is
   in `e2e/freighter/pin.json`).
2. Compute its checksum: `sha256sum freighter.crx`.
3. Update `version`, `sha256` and `url` in `e2e/freighter/pin.json`.
4. Re-check the onboarding selectors in `e2e/freighter/onboarding.ts` against the new UI.
5. Run the workflow with `workflow_dispatch` and confirm the nightly job passes.

`e2e/freighter/extension.ts` refuses to load the extension when the CRX checksum does not match
the pin, so a stale pin fails loudly instead of silently testing a different build.
