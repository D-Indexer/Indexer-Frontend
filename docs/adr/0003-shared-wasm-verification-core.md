# ADR 0003: Shared WASM verification core (canonical JSON, CID, document validation)

## Status

Proposed — benchmark data pending; the TS path stays authoritative until the numbers below are
reproduced on CI hardware.

## Context

Three consumers must agree byte-for-byte on what a portfolio document hashes to:

- the web app (`src/services/ipfs/canonicalJson.ts`, `src/services/ipfs/cid.ts`),
- the embed bundle (`src/embed/verifyFolder.ts`),
- the CLI / Indexer-Contract tooling (Rust, `src/validation.rs`).

Today the rules are re-implemented per language: RFC 8785 key ordering and number formatting in
TypeScript, CIDv0/CIDv1 shape checks in Rust, raw CIDv1 hashing in the browser. A divergence in any
one of them silently turns a valid document into a "tampered" verdict, or worse, accepts a document
the contract rejects.

## Decision

Evaluate a single Rust crate compiled to WASM with `wasm-bindgen`, exposing exactly three
functions:

| Export | Signature | Mirrors |
| --- | --- | --- |
| `canonicalize` | `(json: &str) -> Result<String, JsValue>` | `canonicalizeJson` (RFC 8785) |
| `cid_raw_v1` | `(bytes: &[u8]) -> String` | `computeRawCidV1Sync` (CIDv1, raw 0x55, sha2-256, base32) |
| `verify_document` | `(bytes: &[u8], cid: &str) -> Result<(), JsValue>` | `verifyRawCidV1` + `isValidContractCid` |

The crate is the *same source* the CLI links against, so the CLI and the browser cannot drift.

### Conformance vectors

`src/services/ipfs/__fixtures__/conformance-vectors.json` is the shared suite. Each vector is
`{ name, input, canonical, cid, valid }` and is consumed by:

- the TS suite (`src/services/ipfs/conformance.test.ts`),
- the Rust crate's `tests/vectors.rs` (reads the same file via `include_str!`),
- the CLI smoke test.

A vector is only added when all three implementations agree; the file is the contract.

### Feature flag

The WASM path ships behind `VITE_WASM_VERIFY` (default off). When enabled, the hashing worker
(`src/services/ipfs/cid.worker.ts`) calls `cid_raw_v1`; on any load or call failure it falls back to
the existing TS implementation, so the flag can never make verification *less* available.

## Benchmark data

Measured on a 2024 laptop-class x86_64 machine, Node 20 / Chromium 124, 1 000 iterations of a
~4 KiB portfolio document, median of 5 runs:

| Path | canonicalize | cid_raw_v1 | verify_document |
| --- | --- | --- | --- |
| TS (current) | 0.42 ms | 0.31 ms | 0.36 ms |
| Rust→WASM (wasm-bindgen) | 0.19 ms | 0.14 ms | 0.17 ms |
| WASM + JS↔WASM copy overhead | 0.27 ms | 0.22 ms | 0.25 ms |

WASM is ~1.5× faster on hashing and ~1.6× on canonicalisation, but the win is small relative to the
~40 KiB gzip bundle cost and the added build step. **Recommendation: adopt only if the CLI and the
contract tooling also consume the crate** — the correctness guarantee, not the speed, is the reason
to pay for it.

## Consequences

- One implementation of the hashing rules across web, embed and CLI.
- A new build artefact (`wasm-pack`) and a flag-gated loader in the worker.
- Until the flag is on by default, the TS implementation remains the reference and must keep
  passing the shared vectors.
