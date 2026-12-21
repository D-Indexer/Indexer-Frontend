## Summary

<!-- What changed and why. Link the issue: Closes #123 -->

## Protected paths (security review required)

Tick any path this PR touches. CODEOWNERS requests `@D-Indexer/security-reviewers`
automatically; a security reviewer must approve before merge.

- [ ] `src/services/stellar/` — signing, transaction building, RPC
- [ ] `src/services/ipfs/` — CID computation and content verification
- [ ] `src/features/transactions/`, `src/features/wallet/` — wallet and tx flows
- [ ] `src/config/`, `.env.example`, `src/services/http/` — config and network boundaries
- [ ] `.github/workflows/`, `scripts/`, `package.json`, `contract.lock.json` — CI and supply chain
- [ ] `index.html`, `public/` — headers and embed surface
- [ ] None of the above

## Checklist

- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` pass
- [ ] UI changes include a screenshot and cover keyboard use plus loading, empty and error states
- [ ] No silent fallback to fixture data; no new client-side validation rules
- [ ] New `VITE_*` variables added to `src/config/env.ts`, `.env.example` and `docs/configuration.md`
