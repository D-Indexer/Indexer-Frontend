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
| `VITE_STELLAR_NETWORK` | No | `testnet` | must be `testnet` | Network the app expects the wallet to be on. The contract is not deployed on mainnet. |
| `VITE_SOROBAN_RPC_URL` | No | `https://soroban-testnet.stellar.org` | http(s) URL | Soroban RPC used to simulate, submit and poll transactions and to call `verify_portfolio`. Kept for compatibility; also used as the last-resort provider when `VITE_SOROBAN_RPC_URLS` is set. |
| `VITE_SOROBAN_RPC_URLS` | No | none | comma-separated http(s) URLs | Ordered Soroban RPC provider pool. Reads (`getAccount`, simulation, `verify_portfolio`, `get_portfolio`) and `getTransaction` polling fail over to the next provider when one is down, unhealthy or lagging behind the highest ledger seen. Writes are submitted to exactly one provider and never resubmitted. |
| `VITE_IPFS_GATEWAY_URL` | No | `https://ipfs.io/ipfs` | http(s) URL | Gateway used to read portfolio and template JSON (`<gateway>/<cid>`). Use `http://localhost:8080/ipfs` with the backend's local Kubo node. |
| `VITE_EXPLORER` | No | `stellar.expert` | `stellar.expert`, `stellarchain`, or `none` | Block explorer provider used to link to accounts, contracts, and transactions. Use `none` for local standalone networks to avoid broken links. |
| `VITE_DEMO_MODE` | No | `false` | `true` enables it | Serves bundled fixtures, shows a persistent "Demo data" banner and disables wallet transactions. |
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

## Demo mode

With `VITE_DEMO_MODE=true` the app does not call the backend. Templates, a sample folder
(`demo.folder`) and its portfolio come from `src/data/fixtures`. Every page shows a "Demo data"
banner, and claim/mint/update buttons are disabled. Without demo mode, fixtures are never used:
API failures show an error state with a retry button.

## Framing and clickjacking

The Folder app must not be framed by other sites, because a malicious page could overlay it and trick a user
into clicking "Sign" on a claim or update. Two layers enforce this:

1. **Response headers (primary).** [`public/_headers`](../public/_headers) sends
   `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY` on every path. Vite copies
   `public/` into `dist/`, so the file ships with the build. Cloudflare Pages and Netlify-style hosts read it
   directly. The `<folder-verify>` embed is a script, not an iframe, so it keeps working on third-party pages.
2. **Runtime guard (defence in depth).** `useWalletGuard` treats `window.top !== window.self` as a blocked
   state. Every write action is disabled and the page shows an explanation. This covers hosts that strip or
   cannot set headers, such as IPFS gateways.

### Deploying where headers cannot be set

Gateways that serve `dist/` without custom headers (for example `ipfs.io` or `dweb.link`) cannot send
`frame-ancestors`. The runtime guard still blocks writes there, but the page remains frameable for display.
If you control a reverse proxy in front of the gateway, add the same headers:

```nginx
add_header Content-Security-Policy "frame-ancestors 'none'" always;
add_header X-Frame-Options "DENY" always;
```

Verify after deploying with `curl -sI https://<host>/ | grep -i -E 'frame-ancestors|x-frame-options'`.

### Trusted Types

`public/_headers` also sends `Content-Security-Policy-Report-Only: require-trusted-types-for 'script'; trusted-types folder-qr-svg`.
The rollout, the single allowed policy, and the lint rules that ban DOM XSS sinks are in [`docs/trusted-types.md`](trusted-types.md).
