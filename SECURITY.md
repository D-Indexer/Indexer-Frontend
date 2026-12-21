# Security Policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
[security advisories](https://github.com/D-Indexer/Indexer-Frontend/security/advisories/new)
rather than opening a public issue. We aim to acknowledge reports within 72 hours.

## Review expectations for protected paths

`.github/CODEOWNERS` routes trust-boundary paths to `@D-Indexer/security-reviewers`.
A PR touching any of the paths below needs an approving review from that team before merge:

| Path | Why it is a trust boundary |
| --- | --- |
| `src/services/stellar/` | Builds, simulates and signs Soroban transactions; wallet and RPC handling |
| `src/services/ipfs/` | CID computation, canonical JSON and trustless content verification |
| `src/features/transactions/`, `src/features/wallet/` | Signing UX, wallet session and activity state |
| `src/features/public-portfolio/` | Verification verdicts shown to readers |
| `src/config/`, `.env.example`, `src/services/http/` | Public env parsing and network boundaries |
| `.github/workflows/`, `scripts/`, `package.json`, `contract.lock.json` | CI, release and supply-chain integrity |
| `index.html`, `public/` | Headers, embed surface and static assets |

Reviewers check that: signing payloads match what the UI shows, no secret or private key is
handled client-side, verification never trusts a single gateway, and no silent fallback to
fixture data is introduced. `node scripts/check-codeowners.mjs` runs in CI and fails when a
file under `src/` has no owner.
