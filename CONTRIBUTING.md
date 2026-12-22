# Contributing to Folder Frontend

Thanks for helping! This guide is short on purpose; the [README](README.md) covers setup.

## Workflow

1. Pick an issue (start with `good first issue`) and comment that you're taking it.
2. Branch from `main`: `feat/<short-name>` or `fix/<short-name>`.
3. Keep PRs small and focused. Explain *why* in the description and link the issue.
4. Before pushing, run what CI runs:

   ```bash
   npm ci
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

5. UI changes: include a screenshot, and check keyboard use plus the loading, empty and error states.

## Git hooks

`npm ci` installs [simple-git-hooks](https://github.com/toplenboren/simple-git-hooks) via the
`prepare` script. The hooks are:

| Hook | Runs |
| --- | --- |
| `pre-commit` | `lint-staged`: ESLint `--fix` + Prettier on staged files |
| `pre-push` | `tsc --noEmit` and `vitest related --run` (tests touching the changed files) |

Skip them when you need to (e.g. a WIP commit or a docs-only push):

```bash
SKIP_SIMPLE_GIT_HOOKS=1 git commit -m "wip"
SKIP_SIMPLE_GIT_HOOKS=1 git push
```

Reinstall after changing the hook config with `npx simple-git-hooks`. Because install scripts are
disabled (see below), `npm ci` does not install the hooks: run `npx simple-git-hooks` once after
cloning. Formatting is Prettier with
`.prettierrc.json` (no semicolons, single quotes, 100 columns); run `npm run format` to apply it.

## Supply-chain policy

- **Signatures:** CI runs `npm audit signatures` after `npm ci` and fails on any invalid registry
  signature or provenance attestation.
- **Install scripts are off.** `.npmrc` sets `ignore-scripts=true`. The allowlist lives in `.npmrc`
  and is empty today: esbuild works without its script. To allow a package, add it there, run
  `npm rebuild <pkg>` in the affected setup, and justify it in the PR.
- **New direct dependencies** must have Sigstore provenance (the "Built and signed on GitHub
  Actions" / provenance badge on the package's npm page). If one does not, the PR must say so in
  its body and explain why it is acceptable. Reviewers check this by hand.
- **Drill (tampered tarball must fail CI):** on a throwaway branch, change one `integrity` value in
  `package-lock.json` to a different, well-formed sha512 and push it. The `ci.yml` run must go red.
  `npm ci` rejects the mismatch with `EINTEGRITY` before `npm audit signatures` runs, so a red run
  is the expected result. Discard the branch afterwards.

## Where code goes

| Path | For |
| --- | --- |
| `src/pages/` | Route-level screens that compose features |
| `src/features/<feature>/` | Product workflows (wallet, folder, portfolio, public-portfolio, templates, transactions) |
| `src/components/ui/`, `src/components/forms/` | Reusable, product-agnostic UI primitives |
| `src/services/` | Backend, IPFS and Stellar adapters. No React here |
| `src/config/` | Env parsing/validation and routes |
| `src/data/fixtures/` | Demo-mode fixtures **only**; never import them outside `services/data` |
| `src/testing/` | Test helpers and shared fixtures |

## Rules of thumb

- Never fall back to fake data silently. Show an error with a retry, or use demo mode.
- Client-side validation should mirror the contract (`Indexer-Contract/docs/VALIDATION.md`), not invent new rules.
- Every `VITE_*` variable is public. Secrets belong in the backend.
- New `VITE_*` variables must be added to `src/config/env.ts`, `.env.example` and `docs/configuration.md`.
- TypeScript: Strict compiler options (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`) are enabled in `tsconfig.json`. Handle undefined index accesses and optional properties explicitly. Non-null assertions (`!`) are lint-banned in `src/services`.
- Tests: Vitest + Testing Library. Query by role/label, as a user would. Network calls are mocked,
  except the opt-in testnet smoke test.

## Adding a Template in 5 Steps

1. **Scaffold template**: Run the CLI generator:
   ```bash
   npm run template:new -- --id <id> --name <Name> --industry <Industry> --fields <field1,field2>
   ```
2. **Metadata schema**: Verify the generated `templates/<id>.json` schema matches `TemplateMetadata`.
3. **Custom layout**: Implement custom layout in `src/features/public-portfolio/templates/layouts/<Name>Layout.tsx` using `TemplateRendererProps`.
4. **Registry**: Ensure the template is registered in `src/features/public-portfolio/templates/registry.ts`.
5. **Validation**: Verify that layout rendering passes tests and accessibility audits.
