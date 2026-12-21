# Security Policy

This repository is the Folder frontend (React + TypeScript + Vite). It holds no secrets: the browser
never sees a private key, uploads go through Indexer-Backend, and IPFS content is untrusted until its
bytes are hashed and compared with the on-chain CID. See
[docs/architecture.md](docs/architecture.md) for the trust boundaries referenced below.

## Supported versions

Only the latest released minor line receives security fixes. Older lines are not patched.

| Version | Supported |
| --- | --- |
| Latest release (`main`, newest `v*` tag) | ✅ |
| Anything older | ❌ |

## Reporting a vulnerability

**Do not open a public issue, PR or discussion for a suspected vulnerability.**

Use GitHub's private vulnerability reporting:
[Security → Report a vulnerability](https://github.com/D-Indexer/Indexer-Frontend/security/advisories/new).
Reports stay private between you and the maintainers until an advisory is published.

Please include:

- the affected version, commit or deployed URL;
- the trust boundary involved (TB1–TB4, see the rubric below);
- reproduction steps or a proof of concept;
- impact, and any suggested fix.

### Response SLAs

| Stage | Target |
| --- | --- |
| Acknowledgement of the report | 3 business days |
| Initial triage and severity rating | 7 business days |
| Fix or mitigation for Critical / High | 30 days |
| Fix or mitigation for Medium / Low | 90 days |
| Public advisory and credit | within 7 days of the fix shipping |

We will keep you updated at each stage and tell you if a target slips.

## Safe harbour

We consider security research conducted in good faith under this policy to be authorised. We will
not pursue legal action or ask GitHub to suspend your account for:

- testing against your own accounts, folders and wallets, or testnet assets;
- research that avoids privacy violations, data destruction and service degradation;
- disclosing the issue to us privately and giving us reasonable time to fix it before publication.

This safe harbour does not cover attacks on third-party infrastructure (Freighter, Soroban RPC
providers, IPFS gateways, Indexer-Backend) — report those to the operator concerned — nor activity
that is illegal or that harms other users.

## Scope

### In scope

- This repository's code: the app (`src/`), the embeddable `<folder-verify>` widget (`src/embed/`),
  and the build/config scripts.
- Client-side verification logic: CID computation and comparison, contract-error mapping, wallet
  network checks, and the trust-boundary assumptions in `docs/architecture.md`.
- Concrete examples:
  - a crafted portfolio JSON or template that renders script/HTML in the app or in the widget;
  - content accepted as verified when its bytes do not hash to the on-chain CID (TB4);
  - the app trusting the indexer for ownership or content integrity (TB3);
  - a transaction signed or submitted for the wrong network, contract or passphrase (TB1/TB2);
  - a read-only simulation result treated as final without on-chain confirmation (TB2);
  - a path-gateway configuration that lets one CID's content read another's storage or cookies;
  - dependency or build-chain issues that affect the shipped bundle.

### Out of scope

- Vulnerabilities in Indexer-Backend, Indexer-Contract, Freighter, Soroban RPC providers or IPFS
  gateways themselves — report them to those projects.
- Issues that require a compromised browser, extension or device, or a malicious wallet the user
  installed themselves.
- Testnet-only faucet/friendbot abuse, spam or rate-limit complaints.
- Missing hardening headers or best-practice findings with no demonstrated impact.
- Automated scanner output with no reproduction or impact statement.
- Social engineering, physical access, or denial of service by volume.

## Severity rubric

Severity is rated with CVSS v3.1 and mapped to the trust boundaries in
[docs/architecture.md](docs/architecture.md). The boundary a finding breaks sets the floor; the
demonstrated impact sets the final rating.

| Severity | TB1 — Browser ↔ Freighter | TB2 — Browser ↔ Soroban RPC / contract | TB3 — Browser ↔ Indexer-Backend | TB4 — Browser ↔ IPFS gateway |
| --- | --- | --- | --- | --- |
| **Critical** | A page can make Freighter sign a transaction the user did not see or approve, or for a different passphrase/contract. | A forged or replayed RPC response makes the app treat an unfinalised or failed transaction as final, moving funds or ownership. | The indexer can substitute an owner or CID that the app accepts without on-chain verification, so a wrong portfolio is shown as verified. | Content that does not hash to the on-chain CID is rendered as verified, or untrusted HTML/JS runs on the app origin. |
| **High** | Network or contract mismatch is not blocked before signing. | Simulation output is trusted for state that only a final on-chain read may confirm. | Ownership or CID from the indexer is used without a `verify_portfolio` / `get_portfolio` check. | A path gateway is used for browsable links, letting one CID read another's storage or cookies. |
| **Medium** | Wallet address or network shown in the UI can diverge from the connected account. | A contract error code is mis-mapped, hiding a failure from the user. | A backend error is silently replaced with demo/fixture data instead of an error with retry. | CID comparison is skipped for one content type, or only a prefix of the hash is compared. |
| **Low** | Cosmetic wallet-state issues with no signing impact. | Misleading but non-blocking status text. | Cache or metadata inaccuracies that do not affect ownership or integrity. | Gateway fetch failures that degrade gracefully to "Verification unavailable". |

## Advisory template

Maintainers publish a GitHub Security Advisory for each confirmed issue, using this structure:

```markdown
### Summary
One paragraph: what is wrong and where (file, function, boundary TB1–TB4).

### Affected versions
Versions / commits affected and the fixed version.

### Impact
Who is affected, what an attacker can do, and which trust boundary is broken.

### Severity
CVSS v3.1 vector and rating, with the rubric row used.

### Proof of concept
Minimal reproduction steps or payload.

### Remediation
What changed in the fix, and any mitigation users or embedders can apply now.

### Credit
Reporter name/handle (with permission) and disclosure date.
```

## Post-incident checklist

- [ ] Confirm the report, assign a severity from the rubric, and open a private draft advisory.
- [ ] Reproduce on the latest release; identify the trust boundary (TB1–TB4) and affected files.
- [ ] Prepare and review the fix privately; add a regression test where the boundary is testable.
- [ ] Release a patch on the supported line and update `CHANGELOG.md`.
- [ ] Publish the advisory with the template above and request a CVE if warranted.
- [ ] Notify **embed-widget consumers**: the `<folder-verify>` bundle is copied onto third-party
      pages, so publish the fixed `dist-embed/folder-verify.js` and tell consumers to rebuild and
      redeploy, noting any change to `site-url`, gateway or RPC configuration.
- [ ] Tell operators of any affected deployment (gateway mode, RPC provider, indexer) what to change.
- [ ] Credit the reporter, then run a short retrospective and record follow-up hardening work.
