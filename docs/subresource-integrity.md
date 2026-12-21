# Subresource Integrity (SRI)

When the bundle is served from a CDN or IPFS gateway, a compromised edge could alter the JavaScript or CSS.
The build therefore pins every local script and stylesheet to a SHA-384 hash (issue #379).

## What the build emits

- `vite.config.ts` (`subresourceIntegrity` plugin) runs after `vite build` writes `dist/`:
  - every local `.js`/`.css` `<script>`/`<link>` in `index.html` gets `integrity="sha384-…"` and `crossorigin`;
  - an inline `<script type="importmap">` in `<head>` lists `integrity` entries for every emitted `.js` chunk, so
    lazily loaded chunks (dynamic `import()`) are verified too.
- Paths stay relative (`base: './'`), so the same hashes work under `/ipfs/<cid>/` or any other sub-path.

## Verifying a build

```sh
npm run build
npm run verify:sri   # node scripts/verify-sri.mjs dist
```

The script re-hashes `dist/` and fails if a tagged reference is missing or mismatched, if an import map entry
points at a missing or altered file, or if an emitted `.js` chunk has no import map entry. CI runs it after the build.

## Browser support

| Asset | Chromium 127+ | Firefox / Safari |
| --- | --- | --- |
| Entry `<script>` and `<link>` tags in `index.html` | verified | verified |
| Dynamically imported `.js` chunks (import map `integrity`) | verified | not verified |
| CSS injected at runtime for lazy chunks | not covered | not covered |

Browsers without import map `integrity` support ignore that key, so lazy chunks load without a hash check there.
The entry bundle, its preloads and the stylesheet are still checked. CSS that Vite injects at runtime for lazy
chunks is loaded by script and cannot carry an `integrity` attribute.

## Notes

- `runtime-config.js` is written at deploy time by the dev container or docker compose, so it is not hashed.
  Its tag is left alone and the verifier ignores it.
- The import map is inline, so the CSP must allow it. The app's `public/_headers` sets only `frame-ancestors`, so no
  `script-src` restriction applies. If a `script-src` policy is added, allow the import map (for example with a hash).
