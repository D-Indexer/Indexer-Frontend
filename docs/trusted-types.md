# Trusted Types

Trusted Types (issue #378) stops DOM XSS at the sink. With `require-trusted-types-for 'script'`, assigning a
string to `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or a script URL throws
unless the value is a `TrustedHTML` / `TrustedScript` / `TrustedScriptURL` object made by an allowed policy.

## Policy

| Item | Value |
| --- | --- |
| Header | `public/_headers`: `Content-Security-Policy-Report-Only: require-trusted-types-for 'script'; trusted-types folder-qr-svg` |
| Allowed policy | `folder-qr-svg` (`TRUSTED_TYPES_POLICY` in `src/utils/trustedTypes.ts`) |
| Default policy | None. Any unwrapped string reaching a sink is a violation. |
| Validation | `createHTML` accepts only the exact markup emitted by `qrToSvg`. Anything else throws. |

No other policy may be created. The CSP allowlist refuses any other name.

## Sink inventory

| Sink | Where | Status |
| --- | --- | --- |
| `dangerouslySetInnerHTML` (QR SVG) | `src/components/ui/TrustedSvg.tsx`, used by `ShareDialog` and `PrintFooter` | Routed through `folder-qr-svg`. The only allowed JSX use. |
| `innerHTML` | None in `src/`, except one test helper in `Markdown.test.tsx` that parses our own static markup | Test-only, lint-suppressed on that line. |
| Markdown renderer | `src/components/ui/Markdown.tsx` | Builds React elements, no raw HTML. |
| Vite preload helper | Generated in the build | Creates `<link>` elements and sets `href`. Not a sink. |
| PWA registration | `registerSW.js` from `vite-plugin-pwa` | Static `<script src>` in the HTML. No runtime sink. |
| `node_modules` | Third-party code | Not audited. Dependency sinks still reach the report-only log. |

## Enforcement and lint

- ESLint (`.eslintrc.cjs`) bans `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`/`writeln`,
  `eval`, `new Function`, and `dangerouslySetInnerHTML` outside `TrustedSvg`. Run with `npm run lint`.
- Violations reach the diagnostics buffer under kind `csp` (`installTrustedTypesReporting` in `src/main.tsx`).
  They appear in "Copy diagnostics". Browser console output is also available in report-only mode.
- Acceptance criterion: zero Trusted Types violations in Chromium E2E runs. `e2e/trusted-types.spec.ts` serves the
  document with the report-only header (the preview server does not send `public/_headers`) and fails on any violation.

## Rollout

1. **Report-only (current).** The header is `Content-Security-Policy-Report-Only`. Violations are logged, not blocked.
2. **Clean release.** Ship one release with zero `csp` events in E2E and in manual QA.
3. **Enforce.** In `public/_headers`, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy`.
   Keep the same directive value. Update this document and `docs/configuration.md`.

Rollback: restore the `-Report-Only` header name. No code change is needed.

The header applies only to the hosted app. The `<folder-verify>` embed runs in the host page, which controls its
own policy. Hosts that cannot set headers (IPFS gateways) get no Trusted Types enforcement. This matches the
framing guard described in `docs/configuration.md`.
