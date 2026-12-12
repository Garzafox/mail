# Architecture decision records

One file holds one decision. Name it `NNNN-short-title.md`. Copy `0000-template.md`.

1. Write an ADR for each decision that a new reader cannot see from the code.
2. Never edit an accepted ADR to change the decision. Write a new ADR and mark the old one as superseded.
3. Code has no comments. The ADR is the place for the reason.

## Index

| ADR  | Decision                                              |
| ---- | ----------------------------------------------------- |
| 0001 | Record decisions as ADRs                              |
| 0002 | Use ESLint, not Biome                                 |
| 0003 | No code comments                                      |
| 0004 | Strict TypeScript and no casts                        |
| 0005 | Layers and boundaries                                 |
| 0006 | Convex authorization builders                         |
| 0007 | CI cost design                                        |
| 0008 | Lint canaries                                         |
| 0009 | Static server and security headers                    |
| 0010 | Keep the template in sync                             |
| 0011 | Typed env config modules                              |
| 0012 | One wide event for each unit of work                  |
| 0013 | Branded types for semantic strings                    |
| 0014 | One module owns each table                            |
| 0015 | New-version toast                                     |
| 0016 | Temporal time module and Date ban                     |
| 0017 | Merge trust: who merges a pull request                |
| 0018 | Owner path check                                      |
| 0019 | Lighthouse budget and pull request comment            |
| 0021 | Personal data inventory with a coverage test          |
| 0022 | One production environment (superseded in part, 0032) |
| 0023 | TanStack Start on Nitro with a nonce CSP              |
| 0024 | Jitless Zod in the browser                            |
| 0025 | SOPS with placeholder recipients                      |
| 0026 | React Aria Components for hard widgets                |
| 0027 | Mail schema: four tables, branded keys, bounded lists |
| 0028 | Google sign-in for one account                        |
| 0029 | Resend inbound webhook: verify, claim, fetch, copy    |
| 0030 | Mail view: safe HTML, attachment download, trash      |
| 0031 | Off-site backup of Convex                             |
| 0032 | Staging and production deploy                         |
| 0033 | Compose, reply and send through Resend                |
| 0034 | Local fake login and the E2E mail flow                |
