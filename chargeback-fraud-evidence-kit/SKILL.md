---
name: chargeback-fraud-evidence-kit
description: "Organize a physical-goods fraud or non-delivery dispute into a local evidence checklist and printable dossier. Use for case review with Stripe or Shopify Payments and Visa or Mastercard reason codes."
license: MIT
---

# Chargeback & Fraud Evidence Kit

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read the selected dispute through the connected Stripe or Shopify Payments plugin, connector or MCP. Join relevant order, fulfillment, refund and policy records through connected Shopify or support tools when available. Use redacted facts, outcome codes and attachment references. Exclude raw card, account and customer details.

Map the results to [the input contract](references/evidence-contract.md) and write `tmp-input.json` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.json --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required JSON shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-dispute-case.json --out ./out
```

### Review the output

Resolve missing evidence against original redacted attachments and the processor’s live dispute before submitting.

## Deliverables

- `evidence-checklist.json` with applicable checks and chronological events.
- `dispute-dossier.html` with a printable case summary, evidence index and timeline.

## Boundaries

Keep the normalized dispute data and generated files local. Strip card, account and customer details. Attach authentic records and confirm the reason, deadline and policies in the processor dashboard. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · Local Agent only
