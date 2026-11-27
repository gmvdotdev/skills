---
name: sales-profit-health-audit
description: "Audit two weeks of merchandise sales and profit from itemized order data. Use for weekly net sales, gross margin, AOV, refunds, channel comparison and SKU exceptions."
license: MIT
---

# Sales & Profit Health Audit

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read Shopify order lines for both seven-day windows, line discounts, refunds and item costs through the connected Shopify plugin, connector or MCP. Join actual payment fees from Shopify or a connected payment tool such as Stripe, and allocate fees and costs to the merchandise lines.

Map the results to [the input contract](references/csv-formats.md) and write `tmp-input.csv` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.csv --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required CSV shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-orders.csv --out ./out
```

### Review the output

Review the current and prior windows, then prioritize loss-making SKUs and channels with high refunds.

## Deliverables

- `report.json` with daily, channel, SKU and summary figures plus explicit anomaly flags.
- `dashboard.html` with sales and gross-profit trend, fee bridge and exception table.

## Boundaries

Use a consistent reporting currency and merchandise accounting basis. Pass charge or cost totals per item row and keep tax, shipping and duties out of gross sales. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
