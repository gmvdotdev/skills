---
name: wismo-returns-support-playbook
description: "Cluster support and returns tickets into order status, fit, damage, missing items, delayed refunds and customs. Use for a root-cause report and draft Gorgias or Zendesk replies."
license: MIT
---

# WISMO & Returns Support Playbook

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read ticket or return summaries and first-response times through connected Gorgias or Zendesk tools. Join the order reference, SKU, market and fulfillment state through the connected Shopify plugin, connector or MCP. Redact ticket subjects to short issue summaries before writing the input.

Map the results to [the input contract](references/csv-formats.md) and write `tmp-input.csv` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.csv --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required CSV shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-tickets-returns.csv --out ./out
```

### Review the output

Review the leading SKU and contact causes, then verify the internal checks and customer language for each macro.

## Deliverables

- `support-macros.json` with reusable replies, review steps and Gorgias/Zendesk payloads.
- `report.json` and `report.html` with top issues, affected SKUs and reply times.

## Boundaries

Redact names, addresses, order messages and payment data. An agent must verify tracking and eligibility before sending replies or offering remedies. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
