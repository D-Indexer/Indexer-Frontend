# Configuration

Copy `.env.example` to `.env`. Vite reads `VITE_*` variables at build time and compiles them into
the browser bundle, so **never put secrets in them**. Uploads go through Indexer-Backend; the
frontend holds no IPFS or pinning credentials.

The variables are parsed and validated in [`src/config/env.ts`](../src/config/env.ts) at startup.
If a required variable is missing or malformed, the app renders a configuration error screen
listing each problem instead of starting.

| Variable | Required | Default | Validation | Purpose |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | Yes, unless demo mode | none | http(s) URL | Indexer-Backend base URL (`/folders`, `/portfolios`, `/templates`, `/upload`). |
| `VITE_FOLDER_CONTRACT_ID` | Yes, unless demo mode | none | `C` + 55 base32 chars | Folder contract that transactions are built against. Testnet: `CDDQK74SMH4RB4HYLHM6BYZPTAMDMRISHW5Q274KADVZVFD57K43O6KV`. |
| `VITE_STELLAR_NETWORK` | No | `testnet` | `testnet`, `futurenet` or `standalone` | Network the app expects the wallet to be on. `standalone` is a local Stellar Quickstart node for development and is refused in production builds. The contract is not deployed on mainnet. |
| `VITE_STELLAR_NETWORK_PASSPHRASE` | No | Quickstart default | non-empty; `standalone` only | Custom network passphrase, for a Quickstart started with its own `--network-passphrase`. Other networks use their public passphrase and reject a different value. |
| `VITE_SOROBAN_RPC_URL` | No | network default (testnet: `https://soroban-testnet.stellar.org`; standalone: `http://localhost:8000/soroban/rpc`) | http(s) URL | Soroban RPC used to simulate, submit and poll transactions and to call `verify_portfolio`. Kept for compatibility; also used as the last-resort provider when `VITE_SOROBAN_RPC_URLS` is set. |
| `VITE_SOROBAN_RPC_URLS` | No | none | comma-separated http(s) URLs | Ordered Soroban RPC provider pool. Reads (`getAccount`, simulation, `verify_portfolio`, `get_portfolio`) and `getTransaction` polling fail over to the next provider when one is down, unhealthy or lagging behind the highest ledger seen. Writes are submitted to exactly one provider and never resubmitted. |
| `VITE_IPFS_GATEWAY_URL` | No | `https://ipfs.io/ipfs` | http(s) URL | Gateway used to read portfolio and template JSON (`<gateway>/<cid>`). Use `http://localhost:8080/ipfs` with the backend's local Kubo node. |
| `VITE_EXPLORER` | No | `stellar.expert` (`none` on standalone) | `stellar.expert`, `stellarchain`, or `none` | Block explorer provider used to link to accounts, contracts, and transactions. Standalone has no public explorer, so values are shown copyable without links. |
| `VITE_DEMO_MODE` | No | `false` | `true` enables it | Serves bundled fixtures, shows a persistent "Demo data" banner and disables wallet transactions. |
| `VITE_DEV_TOOLS` | No | `false` | `true` enables it | Mounts the developer contract playground at `/dev/contract`: read-only Folder view functions simulated against the RPC, with decoded results, errors, cost and latest ledger. Always on in development builds (`vite dev`); in production builds the route is absent unless this is `true`. |
| `VITE_ERROR_REPORTING_DSN` | No | none | http(s) URL | Sentry-compatible DSN for opt-in error reporting. Empty disables it: the SDK is lazy-loaded only when set, so it adds nothing to the bundle. Events are scrubbed of Stellar addresses, folder names, CIDs and XDR before send and tagged with error catalog codes. |

## Runtime Configuration (`/config.json`)

To deploy a single pre-built `dist/` bundle across multiple staging or production environments,
the frontend supports runtime configuration.

At boot before React renders, `src/main.tsx` requests `/config.json` with `{ cache: 'no-store' }`.
Any variables present in `/config.json` take precedence over build-time `VITE_*` variables.
See `public/config.example.json` for an example configuration file.

Precedence order:
1. Runtime `/config.json` served at the host root.
2. Build-time `VITE_*` variables baked into bundle via Vite.
3. System defaults declared in `src/config/env.ts`.

## Local Quickstart (standalone)

For development against a local network, run a Stellar Quickstart node and point the app at it:

```sh
docker run --rm -p 8000:8000 stellar/quickstart --local
```

The node must expose Soroban RPC (check the `stellar/quickstart` README for the flag your image
version needs). With the default port mapping it serves RPC at `http://localhost:8000/soroban/rpc`
and Friendbot at `http://localhost:8000/friendbot`. Deploy the Folder contract to that network and set:

```sh
VITE_STELLAR_NETWORK=standalone
VITE_FOLDER_CONTRACT_ID=<contract deployed to Quickstart>
# Only if Quickstart was started with a custom --network-passphrase:
# VITE_STELLAR_NETWORK_PASSPHRASE=<passphrase>
```

In Freighter, add a custom network with the RPC URL above and the same passphrase (the default
is `Standalone Network ; February 2017`). The app compares passphrases, not network names, so the
custom network name does not matter. Explorer links are disabled on standalone; transaction hashes
and addresses are shown copyable instead.

`standalone` is refused in production builds (`import.meta.env.PROD`): the configuration error screen
lists the problem instead of starting the app.

## Demo mode

With `VITE_DEMO_MODE=true` the app does not call the backend. Templates, a sample folder
(`demo.folder`) and its portfolio come from `src/data/fixtures`. Every page shows a "Demo data"
banner, and claim/mint/update buttons are disabled. Without demo mode, fixtures are never used:
API failures show an error state with a retry button.
