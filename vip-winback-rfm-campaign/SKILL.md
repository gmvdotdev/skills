---
name: vip-winback-rfm-campaign
description: "Score customer recency, frequency and monetary value, identify VIP and at-risk audiences, and draft their campaign emails. Use for repeat-purchase and customer retention planning."
license: MIT
---

# VIP Win-back RFM Campaign

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read Shopify customer and completed-order history through the connected Shopify plugin, connector or MCP. Use Shopify or a connected Klaviyo tool to verify marketing permission for each customer. Compute recency from the latest completed order and keep the required permissioned contact fields local.

Map the results to [the input contract](references/csv-formats.md) and write `tmp-input.csv` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.csv --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required CSV shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-customers.csv --out ./out
```

### Review the output

Review the RFM scores, confirm audience consent, and preview the two messages before preparing a campaign.

## Deliverables

- `rfm-segments.csv` with row-level scores.
- `klaviyo-audience.csv` and `shopify-segments.csv` for consented draft audiences.
- Two responsive email templates for each provider, plus `report.json` and `preview.html`.

## Boundaries

Use only permitted and redacted data. Keep customer CSVs local. Campaign files require provider-side consent rechecking and test recipients. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
