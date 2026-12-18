# Release checklist

- [ ] Run `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- [ ] Regenerate the Accessibility Conformance Report: `node scripts/acr-evidence.mjs`, then review
      `docs/accessibility/acr.md` and update the evaluation date and any manual results.
- [ ] Confirm the accessibility statement page (`/accessibility`) is linked from the footer.
- [ ] Update `CHANGELOG.md` via release-please and verify the release notes.
