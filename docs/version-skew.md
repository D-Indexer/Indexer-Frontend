# Version-skew recovery

After a deploy, a tab that is still open can request hashed chunks that no longer exist. Navigating to a lazy route then fails with a chunk-load error (`Failed to fetch dynamically imported module`, `ChunkLoadError`, …).

## How it works

- **`version.json`**: `vite build` emits `version.json` next to `index.html` with the build's `commit` and `builtAt`. With `SOURCE_DATE_EPOCH` set, `builtAt` is that fixed instant, so reproducible builds stay byte-identical. Without it, `builtAt` is the current time.
- **`__BUILD_COMMIT__`**: the same commit is compiled into the bundle, so the running app knows which build it is.
- **`lazyWithRecovery()`** (`src/utils/lazyWithRecovery.ts`): wraps `React.lazy`. On a chunk-load error it fetches `version.json` with `cache: 'no-store'`. If the deployed commit differs from the running one, it reloads the page once.
- **Loop guard**: the deployed commit is recorded in `sessionStorage` (`folder:version-skew-reload`) before reloading. A second failure for the same deployed commit does not reload again and the error is shown as before.
- **Transactions**: `stellarService.invoke` counts itself as in flight (`src/services/transactionActivity.ts`). A reload that is due while a transaction is in flight waits until it settles.

Genuine failures are unchanged: non-chunk errors are rethrown without any network request, and when `version.json` is missing (for example in `npm run dev`) or unreadable, no reload happens.

## Limits

- The failing render still shows the error boundary for the moment before the reload; this is not hidden behind a loading state.
- A transaction that never settles defers the reload indefinitely. The user can reload manually.
- The app has no service worker, so "new version available" prompts are not implemented.
