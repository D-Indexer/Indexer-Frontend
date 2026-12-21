# Private portfolio sections

Owners can keep some content (for example a phone number or salary expectations) visible only to people they share a link with. IPFS content is public, so these sections are encrypted in the browser before they are pinned.

## Format

- `PortfolioContent.private_sections` holds `{ alg: "AES-GCM-256", iv, ciphertext }` (base64url). It replaces plaintext private sections; they never appear in `sections`.
- The key is a random 256-bit value. It is not stored in the document.
- Share links carry the key in the URL fragment: `https://<host>/p/<name>.folder#k=<key>`. Browsers do not send fragments to servers or in the `Referer` header.

## Public page

- Without `#k=`, the page shows a notice that private sections exist and does not decrypt them.
- With `#k=`, the page decrypts in the browser and merges the sections into the view. It then removes the fragment from the address bar with `history.replaceState`, so the key is not left in history.
- A wrong or outdated key shows an error. The public content is still shown.
- The `Referrer-Policy` is `strict-origin-when-cross-origin`. Diagnostics report the page URL without the fragment. RUM reports only the route template and origin.

## Rotation

Encrypt again without reusing the key, then publish with `update_portfolio`. Old CIDs keep their old envelope, so their old keys still decrypt them. Links made with the old key stop working for the current version. Re-share a new link to give access.

## Threat model

Protects:

- The content of private sections from IPFS gateways, the indexer and the backend, which only see ciphertext.
- Casual disclosure: the key is not in the page HTML, the indexed document or analytics.

Does not protect:

- Anyone who has a share link. The key is bearer-style, so access cannot be revoked for old versions.
- Anyone who reads the plaintext while the owner's browser has it open.
- Metadata: the CID, the folder name, the public sections and the update time stay public. The ciphertext length reveals roughly how much private content there is.
- Access by a page that has the key in memory (for example, a compromised page or browser extension).
- A link that is copied, forwarded or pasted somewhere public, including into chat or screenshots.
