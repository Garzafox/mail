# 0025. SOPS with placeholder recipients until the owner makes the age keys

Status: accepted
Date: 2026-12-11

## Context

The plan of 2026-12-10 keeps all secrets as SOPS ciphertext with age keys, in this public repository. The owner has not made the age keys yet (issue #17). An agent must not make or keep a key for the owner. The config, the files and the tests must merge before the keys exist.

We looked at these options:

1. Encrypt to a throwaway age key and delete its private key. The files then look real, but nobody can open them, and the key is a real key that nobody holds.
2. Put fake `ENC[...]` text in the files. This looks like ciphertext and is not. A reader can trust it by mistake.
3. Put placeholder recipients in `.sops.yaml` that are not age keys, and the value `PLACEHOLDER` in each file.

## Decision

We use option 3.

1. Each recipient in `.sops.yaml` starts with `PLACEHOLDER_AGE_KEY_`. `sops` refuses it, so nobody can encrypt to it.
2. Each file in `secrets/` is plain YAML. Each value is `PLACEHOLDER`.
3. `tests/sopsRecipients.test.ts` accepts the placeholder state or the real state, never a mix. In the placeholder state, a value other than `PLACEHOLDER` fails. In the real state, a value that is not `ENC[AES256_GCM,...]` fails, and the recipients of each file must match `.sops.yaml`.
4. Two holders open every file: `owner` (the owner machine) and `offline` (an offline copy). The CI key `ci_prod` also opens both files.
5. The runtime secrets go to the Convex production environment. Better Auth and the Resend webhook run in Convex. The Nitro container reads no secret, so it has no recipient.
6. `convex/lib/env.ts` reads each secret name once from `CONVEX_SECRET_NAMES`. Each secret is optional until a feature uses it. `ALLOWED_EMAIL` must be an email when it is set.

## Consequences

The config and the tests merge now. The owner replaces the placeholders in one pull request (`docs/secrets.md`, "Put in the real keys"). The test then checks the real recipients with no change to the test.

The env module does not fail when a secret is missing. The feature that uses a secret must fail when it is missing.
