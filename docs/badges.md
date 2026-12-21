# "Verified on Stellar" badges

Owners can embed a badge in a GitHub README or on a personal website. Markdown and most static sites cannot run the
[`<folder-verify>` widget](./embed.md), so they use a plain SVG image instead.

## How it works

1. The share dialog on a public portfolio (**Share / QR code → Badge**) generates Markdown and HTML snippets for the
   folder, with a live preview. Light and dark variants are available.
2. The image comes from Indexer-Backend. The backend performs the on-chain verification and returns the result as an
   SVG. The frontend does not decide the badge state.
3. Each snippet links the badge to the canonical public page (`/p/<folderName>`). That page is the verifiable source.
   The badge is a summary of the server's check, not proof on its own.

Snippets for `jane.folder` (the dark variant adds `?theme=dark` to the image URL):

```md
[![Verified on Stellar](https://<backend>/badge/jane.folder.svg)](https://<app>/p/jane.folder)
```

```html
<a href="https://<app>/p/jane.folder"><img src="https://<backend>/badge/jane.folder.svg" alt="Verified on Stellar" /></a>
```

The image host is `VITE_API_URL` (see [configuration.md](./configuration.md)).

## Backend contract

This endpoint is implemented in **Indexer-Backend**, not in this repository. Backend tracking issue: _to be linked
once it is created in Indexer-Backend_.

```
GET /badge/:folderName.svg?theme=light|dark
```

| Aspect | Requirement |
| --- | --- |
| `folderName` | Percent-encoded folder name. Required. |
| `theme` | `light` (default) or `dark`. Any other value is treated as `light`. |
| Verification | Performed server-side, using the same checks as the `<folder-verify>` widget. |
| Response | `200` with `Content-Type: image/svg+xml`. The SVG has a `<title>` and `role="img"`, and states the result in text (for example "Verified on Stellar" or "Not verified"), so the meaning does not depend on colour. |
| States | Verified, Not verified (unclaimed folder or no portfolio NFT), and Unavailable (indexer, RPC or IPFS failure). Unavailable must never be rendered as verified. |
| Caching | `Cache-Control: public, max-age=300` and an `ETag` derived from the rendered SVG. Clients can revalidate with `If-None-Match` and receive `304`. |
| Errors | Unknown folders return `404`. Other failures return `5xx`. Neither returns a "verified" badge. |
| Abuse | Rate-limited like other public read endpoints. Requests must not trigger an uncached RPC call each time. |

## Notes for owners

- A badge can be stale for up to `max-age` seconds after an on-chain change.
- Anyone can embed a badge. It shows only what the server reports for that folder name.
- For the strongest check, open the linked page and, if needed, download the proof bundle.
