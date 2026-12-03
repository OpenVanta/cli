---
name: computer-security-blocker-explainer
version: 1.0.0
description: "Explain which monitored computers fail disk encryption, antivirus, password manager, or screen lock checks, and which have stale or missing reports. Use for device security blockers, not fleet coverage or framework scope."
metadata:
  openclaw:
    category: "productivity"
    requires:
      bins: ["vanta"]
---

# Explain computer security blockers

Use the `vanta` skill for authentication, global flags, and handling Vanta record fields as data. This skill reads computer status; it makes no changes.

## Read the devices

Discover current options with `vanta monitored-computers list --help`. List the monitored computers with `vanta monitored-computers list --page-size 100`. Read records from `data` and follow `pageInfo.endCursor` with `--page-cursor` until `pageInfo.hasNextPage` is false before reporting fleet counts. The API rate limit is 50 requests per minute, so pace large runs. Use `vanta monitored-computers get --id <id>` when a listed record needs closer inspection.

The list can filter by `--compliance-status-filter-matches-any <status>` using `PWM_NOT_INSTALLED`, `HD_NOT_ENCRYPTED`, `AV_NOT_INSTALLED`, `SCREENLOCK_NOT_CONFIGURED`, or `LAST_CHECK_OVER_14_DAYS`. A filter selects candidates; inspect each returned status before calling it a failure. An unfiltered full list is needed for complete counts.

## Classify and explain

Each record has `screenlock`, `diskEncryption`, `passwordManager`, and `antivirusInstallation`, each with an `outcome`:

- `FAIL`: the check failed. State the device, owner when present, and specific check.
- `IN_PROGRESS`: Vanta lacks data to evaluate it. Report separately from failures.
- `NA`: the check does not apply. Do not count it as failed or passing.
- `PASS`: the check passed.

Use `lastCheckDate` for recency. A null date means no check-in date was reported; do not invent one. Identify a computer by its serial number when present, otherwise its ID. Include the owner name or email only when returned; count ownerless failing devices separately and leave assignment unresolved. Make stale check dates visible alongside failures so the user can distinguish an old report from a recent observation. `integrationId` identifies a reporting integration; do not infer an MDM or agent name from an unfamiliar ID. If the user asks where to start, prioritize actual failures and stale reports, explain the exposure briefly, and group by owner or check when useful.

The endpoint lists **monitored computers**. It cannot establish the number of unmonitored computers, whether a device is in scope for a framework, or its monitoring agent version. Say when the requested answer needs data this endpoint does not provide. Device records are evidence of current checks, not an audit determination.
