# Content moderation

Anyone can publish to a public page, and the Folder contract and IPFS keep what is published. This
frontend lets its operator hide abusive content **from its own pages**, transparently, without
removing anything from the chain, IPFS or the indexer. Moderation is opt-in and off by default.

## What it does and does not do

- **Hides, does not delete.** A matching portfolio shows an interstitial that states the reason and
  reveals the CID with a gateway link. A visitor can still open the content with "Show content anyway".
- **Applies to this frontend only.** Other frontends, the indexer and the blockchain may still show
  the content. The interstitial says so.
- **Verifiable.** The denylist is signed by an operator key. The frontend verifies the signature in
  the browser and ignores any list that does not verify, logging a `[moderation]` diagnostic to the
  console.
- **Decentralised verification is unchanged.** Verification still uses the on-chain CID and the
  content hash. Moderation only changes what this frontend renders.

Other frontends may choose differently: they can use their own list, no list, or a stricter policy.

## Configuration

| Variable | Purpose |
| --- | --- |
| `VITE_MODERATION_DENYLIST_URL` | URL of the signed `denylist.json`. Empty disables moderation. |
| `VITE_MODERATION_PUBLIC_KEY` | Base64 SPKI DER public key, ECDSA P-256. Required with the URL. |
| `VITE_MODERATION_REPORT_URL` | Backend endpoint for "Report". Empty hides the action. |

See [`configuration.md`](configuration.md) for validation rules.

## Denylist format

```json
{
  "payload": {
    "version": 1,
    "issuedAt": "2026-12-01T00:00:00Z",
    "entries": [
      { "kind": "cid", "value": "bafkrei...", "reason": "copyright" },
      { "kind": "folder", "value": "example-name", "reason": "impersonation" }
    ]
  },
  "signature": "<base64>"
}
```

- `kind` is `cid` (exact match on the CID shown on the page) or `folder` (case-insensitive folder name).
- `reason` is one of `illegal`, `copyright`, `harassment`, `impersonation`, `spam`, `other`.
- `signature` is an ECDSA P-256 / SHA-256 signature over the **JCS canonical JSON** of `payload`
  (RFC 8785: sorted keys, no whitespace), in IEEE P1363 `r‖s` form, base64-encoded. Note that
  OpenSSL emits DER signatures by default, which WebCrypto rejects; use the snippet below.

### Generating a key and signing

Keep the private key offline. Only the public key goes into the frontend configuration.

```bash
openssl ecparam -name prime256v1 -genkey -noout -out moderation-key.pem
openssl ec -in moderation-key.pem -pubout -outform DER | base64 -w0   # → VITE_MODERATION_PUBLIC_KEY
```

Sign with Node (keys must be ASCII, which is the case for CIDs and folder names; otherwise use a JCS library):

```js
import { createPrivateKey, sign } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const payload = JSON.parse(readFileSync('payload.json', 'utf8'))
const canonical = JSON.stringify(sortKeys(payload)) // sorted keys, no whitespace
const key = createPrivateKey(readFileSync('moderation-key.pem'))
const signature = sign('sha256', Buffer.from(canonical), { key, dsaEncoding: 'ieee-p1363' })
writeFileSync('denylist.json', JSON.stringify({ payload, signature: signature.toString('base64') }, null, 2))

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]))
  }
  return value
}
```

Host `denylist.json` at `VITE_MODERATION_DENYLIST_URL`. It is fetched with `cache: no-cache`, so
updates take effect on the next page load.

## Reporting

The Report action (shown when `VITE_MODERATION_REPORT_URL` is set) sends `POST` JSON:

```json
{ "cid": "bafkrei...", "folder": "example-name", "reason": "spam", "details": "optional text" }
```

- The client adds nothing else: no wallet address, IP-derived data or user agent.
- Each browser may send 3 reports per 24 hours (stored in `localStorage`). This is a usability
  guard only; the **backend must enforce rate limiting** per client and per target, and return `429`
  when it is exceeded. The frontend shows the 429 message.
- The backend owns triage. Reports do not change the denylist automatically.

## Policy

1. **Scope.** Content is hidden only when it appears on the signed denylist. Operators add entries
   for content that is illegal where the operator is located, infringes copyright, harasses or
   impersonates someone, or is spam. Anything else is `other`, with a note in the issue tracker.
2. **Transparency.** Every hidden item shows its reason and CID. Nothing is silently removed.
3. **Review.** Each entry is reviewed by a person before it is signed. Reports are triaged by the
   backend team within the operator's stated response time.
4. **Appeal.** Contact the operator of the site, who will re-review the entry and, if it was added in
   error, publish a new signed list without it. Each denylist carries `issuedAt` so changes are
   auditable. Operators should publish their contact address in the site's footer or README.
5. **Privacy.** Reports and denylist entries contain no visitor identity. Do not add personal data
   beyond what is needed to identify the content.
6. **Limits.** Client-side hiding can be bypassed by anyone who runs their own frontend, and the
   content remains on IPFS and the chain. This is a deliberate design: the goal is that this
   operator's pages do not present abusive content as endorsed, not that the content disappears.

## Diagnostics

| Console message | Meaning |
| --- | --- |
| `[moderation] Denylist ignored: …` | The list could not be fetched, parsed, or verified. No content was hidden because of it. |

If `VITE_MODERATION_DENYLIST_URL` is set without `VITE_MODERATION_PUBLIC_KEY`, the list is ignored
with a diagnostic naming the missing variable.
