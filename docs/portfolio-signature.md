# Owner-signed portfolio documents

A portfolio document may carry the owner's detached signature. It lets anyone check authorship of a copy of the
document (a downloaded proof bundle, a cached copy) without a live contract read. The on-chain CID still answers
whether that content is the owner's *current* content; the signature answers only *who signed these exact bytes*.

## The `signature` member

```json
"signature": {
  "alg": "ed25519-sep53",
  "publicKey": "G...",
  "value": "<base64 of the 64-byte ed25519 signature>",
  "signedAt": "2026-01-02T00:00:00.000Z"
}
```

It is optional. `schema_version` stays `1`: the member is additive and readers that do not know it ignore it (see
[ADR 0002](adr/0002-canonical-json-portfolio-documents.md)). `signedAt` is informational only; it is part of the
`signature` member, which is excluded from the signed bytes, so it is not covered by the signature.

## Signed bytes

1. Copy the document and remove its top-level `signature` member. Nested members are kept.
2. Serialise the copy with RFC 8785 (JCS), as [`canonicalJson.ts`](../src/services/ipfs/canonicalJson.ts) does. Call the
   resulting string `T`, encoded as UTF-8.
3. Form the SEP-53 message `"Stellar Signed Message:\n" + T` (the prefix is ASCII followed by a newline, then `T`).
4. Compute `D = SHA-256(message)`, the 32-byte digest.
5. `value = base64(ed25519_sign(seed, D))`. The ed25519 signature is over the 32 digest bytes, not over `T` itself.

`publicKey` is the signer's Stellar G-address, which encodes the raw 32-byte ed25519 public key.

## Verdicts

Implemented in [`portfolioSignature.ts`](../src/services/ipfs/portfolioSignature.ts) and shown separately from the
on-chain "Verified on Stellar" verdict. The signature never changes the on-chain verdict.

| Status | Meaning | Shown as |
| --- | --- | --- |
| `absent` | No `signature` member (unsigned or legacy document) | Nothing |
| `valid` | `publicKey` is the folder owner's address and the signature verifies over `D` | "Signed by owner" |
| `invalid` | The signature does not verify: content changed after signing, or the value is malformed | Warning |
| `mismatch` | Well-formed signature from a key other than the owner's address (re-keyed document) | Warning |
| `unchecked` | Unknown `alg`, or the browser lacks WebCrypto Ed25519 | Warning |

## Independent check (Node 20+)

This script needs only the document, the owner's G-address and Node's `crypto`. It does not use this codebase.
It assumes the document has no non-integer numbers, which holds for portfolio documents.

```js
// verify-portfolio-signature.mjs: node verify-portfolio-signature.mjs <document.json> <owner-G-address>
import { readFileSync } from 'node:fs'
import { createHash, createPublicKey, verify } from 'node:crypto'

const [file, owner] = process.argv.slice(2)
const doc = JSON.parse(readFileSync(file, 'utf8'))
const { signature } = doc
if (!signature) throw new Error('document is unsigned')
if (signature.alg !== 'ed25519-sep53') throw new Error(`unsupported alg ${signature.alg}`)
if (signature.publicKey !== owner) {
  console.log('mismatch: signed by a key other than the owner')
  process.exit(1)
}

// G-address: base32 of [version byte 0x30, 32-byte key, CRC16]. Bytes 1..32 are the key.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
let bits = 0
let acc = 0
const bytes = []
for (const ch of owner) {
  acc = ((acc << 5) | ALPHABET.indexOf(ch)) & 0xffffff
  bits += 5
  if (bits >= 8) {
    bytes.push((acc >>> (bits - 8)) & 0xff)
    bits -= 8
  }
}
const raw = Buffer.from(bytes.slice(1, 33))
const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex')
const publicKey = createPublicKey({ key: Buffer.concat([spkiPrefix, raw]), format: 'der', type: 'spki' })

// JCS for these documents: sorted keys, JSON-encoded strings, no whitespace.
const canonical = (value) => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  return `{${Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
}
const { signature: _omitted, ...unsigned } = doc
const digest = createHash('sha256').update(`Stellar Signed Message:\n${canonical(unsigned)}`, 'utf8').digest()

const ok = verify(null, digest, publicKey, Buffer.from(signature.value, 'base64'))
console.log(ok ? 'valid: signed by the owner' : 'invalid: signature does not match this content')
process.exit(ok ? 0 : 1)
```

JavaScript's default `sort()` compares UTF-16 code units, which is the key order RFC 8785 requires.

## Test vectors

Not yet generated. Adding them needs a run of the script above against a fixed seed and the in-repo signer. Until then,
the unit tests in `portfolioSignature.test.ts` exercise the same rules with keys generated at test time.

## Related

- [Proof bundle](proof-bundle.md): the signature is part of the content bytes, so an offline bundle carries it.
- [ADR 0002](adr/0002-canonical-json-portfolio-documents.md): canonical JSON and the `schema_version` policy.
