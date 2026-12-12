# Review of the v3.3 rules text

An AI review of `rules/v3.3.json` and `rules/plus-v3.3.json`, done from what
the reviewer knows of Requirements for IT Infrastructure v3.x and the Cyber
Essentials Plus test specification. The published v3.3 documents could not be
read while the review was done, so **nothing here is confirmed**. A person
should check each item against the current NCSC and IASME documents, then tick
it off or open a rules-update issue.

Run `/ce-validate rules` to repeat this review in a project.

## Already fixed

| Check | Change | Why |
|---|---|---|
| `uac-password-protection` | Now says MFA alone is enough; without MFA, both a guessing limit and a password-length rule apply | The old text required a password length even when MFA is used. The requirement offers MFA as one option for each of the two controls. |
| `uac-password-protection`, `sc-device-unlock-throttled` | The guessing limit is now "locks after no more than ten wrong attempts, or no more than ten guesses in five minutes" | "Slows down" did not say how much. |

## To confirm against the published v3.3 document

1. **What changed in v3.3.** The rules were written from v3.x as a whole. Check
   the v3.3 change log and the Danzell question set for anything new, removed
   or reworded, and update the checks to match.
2. **Question numbers.** No check has a `ref` yet. Fill them in from the Danzell
   question set (numbers only, never the question wording).
3. **Cloud MFA when it costs extra.** Confirm whether MFA counts as "available"
   when it's a paid add-on, and say so in `af-cloud-mfa-users` and
   `af-cloud-mfa-admins` if it does.
4. **Phones and tablets under malware protection.** `mp-protection-in-place`
   says "every in-scope device that can run it". Confirm how the requirements
   treat phones and tablets (for example, apps only from the manufacturer's
   store), and say it in the check text.
5. **Password guidance for users.** The requirements ask organisations to help
   users choose unique passwords. There's no check for it yet. Consider adding
   `uac-password-guidance`.

## Checks that are the mod's own, or overlap

These aren't wrong, but an assessor won't ask about them separately. Each one
counts towards the verdict, so a person should decide whether to keep it.

- `fw-iac-inbound-reviewed` applies the inbound-rule approval to
  infrastructure-as-code. It's a way of meeting `fw-inbound-default-deny`, not a
  separate requirement.
- `fw-software-firewall-on` overlaps with the software-firewall half of
  `fw-boundary-protection`.
- `sum-network-firmware` repeats the 14-day rule (`af-patch-14-days`) and the
  support rule (`af-unsupported-software`) for firewalls and routers.

## Cyber Essentials Plus overlay

- The audit's own check that anti-malware is installed, enabled and up to date
  on sampled devices has no plus check. That's partly covered by
  `mp-protection-in-place` and `mp-kept-up-to-date`. Consider adding
  `plus-malware-protection`.
- Confirm the sample sizes, and how long after the Cyber Essentials
  certificate the audit must happen, with the certification body. The panel's
  renewal timeline tells the user to do the same, rather than stating a number.
