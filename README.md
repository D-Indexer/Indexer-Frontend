# Folder Frontend

[![CI](https://github.com/D-Indexer/Indexer-Frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/D-Indexer/Indexer-Frontend/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Folder is a decentralized portfolio tool on Stellar. You claim a folder name (`jane.folder`), pick a
template, and mint a portfolio NFT whose content lives on IPFS. Anyone can open
`/p/jane.folder` and check it against the Folder Soroban contract. This repository is the React +
TypeScript + Vite web app. It connects to [Freighter](https://www.freighter.app/), builds and
submits the contract transactions, uploads content through
[Indexer-Backend](https://github.com/D-Indexer/Indexer-Backend), and renders public, verifiable
portfolio pages.

<!-- TODO: replace with a GIF of connect → claim → mint → /p/<name>.folder (docs/assets/demo.gif) -->
> 📸 _Screenshot / GIF placeholder: claim → mint → public page._

## Status

| Area | Status | Notes |
| --- | --- | --- |
| Freighter connect / disconnect, address display | ✅ | Restores a previous session and watches for account or network switches. |
| Testnet enforcement | ✅ | On-chain actions are blocked with a message when the wallet is not on Testnet. |
| `claim_folder`, `mint_portfolio`, `update_portfolio` | ✅ | Build → simulate → prepare → Freighter sign → submit → poll, with the tx hash linked to stellar.expert. The same pipeline is exercised against the deployed contract by an opt-in integration test (signing with a local key instead of Freighter). |
| Contract error messages | ✅ | All 19 `ContractError` codes from Indexer-Contract `src/errors.rs`. |
| Portfolio content upload via backend | 🟡 | The frontend sends JSON to the backend's `POST /upload` and checks the returned CID. **Indexer-Backend currently accepts only JPEG/PNG/WebP/PDF uploads, so it rejects the portfolio JSON**; the UI explains this. Minting from the UI needs that backend change. |
| Public page `/p/:folderName` + "Verified on Stellar" | 🟡 | Uses `verify_portfolio` / `get_portfolio` on-chain and loads the content from IPFS by the on-chain CID. The contract reads are exercised against testnet by the integration test, and the page has component tests. It has not been run end to end against a live Indexer-Backend yet. |
| Loading / empty / error states, demo mode | ✅ | No silent fixture fallback. Fixtures only with `VITE_DEMO_MODE=true`, behind a visible banner. |
| Config validation | ✅ | Missing or invalid `VITE_*` variables render an error screen. |
| Soroban RPC failover | ✅ | `VITE_SOROBAN_RPC_URLS` lists ordered providers; reads and `getTransaction` polling fail over on outage, unhealthy or lagging providers. Writes go to one provider and are never resubmitted. |
| Accessibility of the main flow | ✅ | Labels, inline errors, focus management, axe checks in tests. Not yet audited with a screen reader. |
| CI (typecheck, lint, test, build) | ✅ | `.github/workflows/ci.yml` runs the four checks as parallel jobs, tests on Node 20 and 22, caches Vitest/TS build info, and exposes a single required check, `ci-required`. |
| More templates, other wallets, i18n, edit history, OG images, mobile layout, Playwright E2E | ⬜ | Tracked as [issues](https://github.com/D-Indexer/Indexer-Frontend/issues). |

## Testnet deployment

| | |
| --- | --- |
| Network | Stellar testnet (`Test SDF Network ; September 2015`) |
| Folder contract | [`CDDQK74SMH4RB4HYLHM6BYZPTAMDMRISHW5Q274KADVZVFD57K43O6KV`](https://stellar.expert/explorer/testnet/contract/CDDQK74SMH4RB4HYLHM6BYZPTAMDMRISHW5Q274KADVZVFD57K43O6KV) |
| Source | [Indexer-Contract `deployments/testnet.json`](https://github.com/D-Indexer/Indexer-Contract/blob/main/deployments/testnet.json) |

## Quick start

Requirements: Node.js 20+, and the [Freighter](https://www.freighter.app/) extension set to
**Testnet** with a [Friendbot](https://friendbot.stellar.org)-funded account.

### Option A: with the backend (real data)

```bash
# 1. Backend: Postgres + IPFS (Kubo) + API + indexer, pointed at the testnet contract
git clone https://github.com/D-Indexer/Indexer-Backend
cd Indexer-Backend && docker compose up --build    # API on http://localhost:3000

# 2. Frontend
git clone https://github.com/D-Indexer/Indexer-Frontend
cd Indexer-Frontend
cp .env.example .env    # defaults point at localhost:3000 and the testnet contract
npm ci
npm run dev             # http://localhost:5173
```

Tip: set `VITE_IPFS_GATEWAY_URL=http://localhost:8080/ipfs` to read content from the backend's
local Kubo node instead of a public gateway.

#### End-to-end local minting checklist

1. `docker compose up --build` in Indexer-Backend (API :3000, Kubo API :5001, gateway :8080).
2. Frontend `.env`: `VITE_API_URL=http://localhost:3000`, `VITE_FOLDER_CONTRACT_ID=<testnet id>`,
   `VITE_IPFS_GATEWAY_URL=http://localhost:8080/ipfs`.
3. Freighter on **Testnet**, account funded via Friendbot.
4. `npm run dev`, connect the wallet, claim a `<name>.folder`.
5. Mint. Upload goes through the backend `/upload` (needs the backend change below) **or**, for
   local development only, set `VITE_IPFS_DEV_KUBO_API=http://localhost:5001` to send the JSON
   straight to Kubo (`/api/v0/add?cid-version=1&raw-leaves=true`). Kubo must allow the dev origin:
   `ipfs config --json API.HTTPHeaders.Access-Control-Allow-Origin '["http://localhost:5173"]'`
   (plus `Access-Control-Allow-Methods ["POST"]`). The option is refused in production builds.
6. Sign the `mint_portfolio` transaction in Freighter, wait for confirmation.
7. Open `/p/<name>.folder` and confirm the "Verified on Stellar" badge and content.

#### Backend change required (pending, Indexer-Backend)

`POST /upload` must accept portfolio JSON so minting works without the dev fallback:

- allow `application/json` (multipart field `file`) up to a size limit (e.g. 256 KiB, one Kubo chunk);
- validate the body parses as JSON (reject otherwise with 400);
- pin it as a raw-leaves CIDv1 (`cid-version=1`, `raw-leaves=true`);
- respond `{ "cid": "<raw CIDv1>" }`. The frontend recomputes the CID and rejects mismatches.

Status: **pending in Indexer-Backend** (tracked from Indexer-Frontend#183).

### Option B: demo mode (no backend, no wallet)

```bash
npm ci
VITE_DEMO_MODE=true npm run dev
```

Demo mode serves bundled fixtures (try `/p/demo.folder`), shows a persistent "Demo data" banner,
and disables on-chain actions.

### Scripts

```bash
npm run dev         # Vite dev server on :5173
npm run typecheck   # tsc --noEmit
npm run lint        # ESLint
npm test            # Vitest + Testing Library
npm run test:coverage # Vitest with V8 coverage and per-directory thresholds
npm run build       # production build in dist/
npm run format      # Prettier (npm run format:check to verify)

# Optional: run claim → mint → update → verify against the testnet contract
FOLDER_TESTNET_SMOKE=1 npx vitest run src/services/stellar/testnet
```

Every `VITE_*` variable is documented in [docs/configuration.md](docs/configuration.md).

### Coverage

`npm run test:coverage` runs Vitest with the V8 provider. Thresholds are enforced per directory in
`vite.config.ts`: `src/services/**` needs ≥ 90% lines and branches, `src/features/**` needs ≥ 70%.
Tests, type declarations, `src/testing/**` and `src/data/fixtures/**` are excluded. CI runs the same
command, so a threshold drop fails the build, and on pull requests it reports coverage for the
changed files in the job summary.

## How it works

1. **Claim**: `claim_folder(owner, "<name>.folder")`. Names follow the contract's rules (3+
   `[a-z0-9-]` before `.folder`, at most 64 characters), checked in the form before signing.
2. **Mint**: the portfolio JSON is uploaded through the backend's `/upload` endpoint (no IPFS
   credentials in the browser). The returned CID must match the contract's CID rules and the
   SHA-256 of the uploaded bytes, and is then anchored with `mint_portfolio(owner, template_id, cid)`.
3. **Update**: same as mint, using `update_portfolio(owner, cid)`.
4. **Verify**: `/p/<name>.folder` resolves the owner through the indexer, calls `verify_portfolio`
   and `get_portfolio` on-chain, and renders the IPFS content with its template.

See [docs/architecture.md](docs/architecture.md) for the module layout.

## JSON Resume import

Portfolio forms can import a local `resume.json` file (JSON Resume schema). The file is read only in the browser and is never uploaded by itself. After parsing, the preview shows the mapped values and requires confirmation before form fields are overwritten.

Field mapping:

- `basics.name` → Name
- `basics.label` → Headline
- `basics.summary` → Bio
- `skills[].name` and `skills[].keywords` → Skills
- `basics.url` and `basics.profiles[].url` → Links
- `work` → `work_history` and `experience`
- `projects` → `projects` and `case_studies`
- `education` → `education`
- `certificates` → `certifications`
- `volunteer`, `awards`, `publications`, and `references` map to matching template fields

Only fields declared by the selected template are inserted into template-specific sections. Invalid JSON, missing `basics`, and wrong field types show a precise error and leave existing form values unchanged.

## Exporting a public portfolio

The public portfolio page has an **Export** menu that needs no wallet. It downloads the verified content as:

- `<folder>.folder.vcf`: vCard 4.0 (RFC 6350) with `FN`, `TITLE`, `NOTE` (bio and CID), `CATEGORIES` (skills), `URL` (links) and `SOURCE` (verification page).
- `<folder>.folder.resume.json`: JSON Resume. Name, headline, bio, skills and links round-trip through the importer above. Free-form sections are not exported.
- `<folder>.folder.md`: Markdown with YAML front matter (`folder`, `name`, `headline`, `cid`, `source`), followed by the bio, skills, links and sections.

The exporters live in `src/features/portfolio/exporters/`.

## Related repositories

- [Indexer-Contract](https://github.com/D-Indexer/Indexer-Contract): Soroban contract (Rust)
- [Indexer-Backend](https://github.com/D-Indexer/Indexer-Backend): API, indexer and IPFS uploads

## Contributing

Issues labelled [`good first issue`](https://github.com/D-Indexer/Indexer-Frontend/labels/good%20first%20issue)
are a good place to start. Read [CONTRIBUTING.md](CONTRIBUTING.md), then open a PR. CI must pass
(typecheck, lint, test, build). The browser bundle is public, so never add secrets to `VITE_*`
variables.

## License

[MIT](LICENSE)
