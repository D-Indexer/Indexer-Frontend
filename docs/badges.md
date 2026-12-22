# "Verified on Stellar" SVG badges

Owners can embed a badge in places where JavaScript cannot run, such as a GitHub README or a static personal site.
The badge is a plain image served by Indexer-Backend. The Share dialog on a public portfolio (**Share / QR code → Badge**)
generates the Markdown and HTML snippets and previews the badge.

## Endpoint (backend contract)

```
GET {VITE_API_URL}/badge/:folderName.svg?theme=light|dark
```

- `:folderName` is the folder name, URL-encoded (`jane.folder`). The frontend uses `encodeURIComponent`.
- `theme` is optional. `light` (default) or `dark`. Any other value is treated as `light`.
- The backend performs the on-chain verification server-side (the same check as the `verify_portfolio` path used by the
  public page and the embed widget). The response is an SVG document; no JavaScript, fonts or external resources.

### Response

| Header | Value |
| --- | --- |
| `Content-Type` | `image/svg+xml; charset=utf-8` |
| `Cache-Control` | `public, max-age=300` (short, so a status change shows within minutes) |
| `ETag` | Strong validator over the rendered SVG body. Return `304 Not Modified` for a matching `If-None-Match`. |

Status codes:

- `200` with the badge in every case where the folder exists. The badge text carries the state (below). Badges are never
  rendered as errors, because GitHub and other hosts cache broken images.
- `404` for an unknown folder name is acceptable; hosts show a broken image.

### States

| State | Shown when | Label |
| --- | --- | --- |
| Verified | The folder has a portfolio NFT and the content hashes to its on-chain CID. | `Verified on Stellar` (green) |
| Not verified | Folder unclaimed, no portfolio, or the content does not match the on-chain CID. | `Not verified` (grey) |
| Unavailable | Indexer, RPC or IPFS error during the check. | `Verification unavailable` (grey) |

Do not cache an `Unavailable` result for longer than `max-age=300`.

### SVG requirements

- Root `<svg>` with `role="img"`, `aria-labelledby` pointing to a `<title>` (e.g. `Verified on Stellar: jane.folder`).
- Light and dark variants chosen by `theme`. Colours must meet WCAG 2.1 AA contrast against the chosen background.
- Fixed `width` and `height` (for example `140x20`) so the README layout does not shift.

## What the badge means

The badge reflects the verification result the server computed at request time. It is a convenience, not proof.
The canonical public page (`/p/<folderName>` on the Folder app) is the verifiable source: it re-checks the chain and
offers the proof bundle download. Snippets link the badge to that page.

## Frontend snippets

`src/features/public-portfolio/badge.ts` builds the URLs:

```markdown
[![Verified on Stellar](https://<api>/badge/jane.folder.svg?theme=light)](https://<app>/p/jane.folder)
```

```html
<a href="https://<app>/p/jane.folder"><img src="https://<api>/badge/jane.folder.svg?theme=light" alt="Verified on Stellar" /></a>
```

## Cross-repo

The endpoint lives in Indexer-Backend. Backend implementation tracking issue: _to be linked_ (create it in the
Indexer-Backend repository from this section and replace this line).
