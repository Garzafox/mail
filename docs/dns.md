# DNS records of the mail domain

This file lists the public DNS records that the mail app needs. The script `scripts/dns-check-cli.ts` reads them and prints `pass` or `fail` for each one. The script only reads public DNS. It needs no account and no key. It changes nothing.

The values of the Resend records come from the domain page in the Resend dashboard. This file holds no such value. Copy each value from that page.

## Records

| Check   | Record type | Name                                       | What the script checks                                                                         | Where the value comes from                  |
| ------- | ----------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `MX`    | MX          | `gggfox.com`                               | An MX record exists. The record with the lowest priority number is the Resend receiving host.  | Resend domain page                          |
| `SPF`   | TXT         | `spfHost` of the config, else `gggfox.com` | Exactly one record starts with `v=spf1`. It has the Resend `include:` when the config sets it. | Resend domain page                          |
| `DKIM`  | TXT         | `<dkimSelector>._domainkey.gggfox.com`     | A record has a non-empty `p=` public key.                                                      | Resend domain page                          |
| `DMARC` | TXT         | `_dmarc.gggfox.com`                        | A record starts with `v=DMARC1` and has `p=none`, `p=quarantine` or `p=reject`.                | Plan of 2026-12-10, start with `p=none`     |
| `A`     | A           | `mail.gggfox.com`                          | The address list holds `mailIp` of the config.                                                 | The public IP address of the Dokploy server |

## Config

The file `scripts/dns-check.config.json` holds the settings. It holds no secret. All values are public DNS data.

| Key            | Meaning                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `domain`       | The root domain.                                                                                       |
| `mailHost`     | The host of the app.                                                                                   |
| `dkimSelector` | The selector of the DKIM record, from the Resend page.                                                 |
| `spfHost`      | The name that holds the SPF record. `null` means the root domain. Resend puts it on `send.gggfox.com`. |
| `spfInclude`   | The host in the Resend `include:` of the SPF record. `null` skips this part of the check.              |
| `mxHost`       | The Resend receiving host. `null` checks only that an MX record exists.                                |
| `mailIp`       | The expected IPv4 address of `mail.gggfox.com`. `null` makes the `A` check fail.                       |

After the Resend domain is verified (issue #18), set `dkimSelector`, `spfHost`, `spfInclude` and `mxHost` to the values that the Resend page shows. The live SPF record of Resend lists `ip4:` ranges and has no `include:`. For this reason `spfInclude` stays `null`. Then the check also catches a wrong value, not only a missing record.

## Run the check

1. Run `pnpm dns:check`. The command needs `dig`.
2. Read the lines. A line that starts with `fail` names the record that is missing or wrong.
3. The exit code is 0 when each check passes. It is 1 when one check fails.

## Weekly run

The workflow `.github/workflows/dns-check.yml` runs the script each Monday and on request. The job fails when a record is missing or wrong. GitHub then tells the owner about the failed run.

## Test

`scripts/dns-check.test.ts` tests the parser and each check with fixture output from a fake resolver. Each test that changes one record proves that the check fails for that record.
