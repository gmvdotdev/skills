---
name: inventory-abc-reorder-planner
description: "Plan inventory replenishment from SKU stock, incoming quantities, recent sales velocity and supplier lead times. Use to find stockout dates, ABC classes and capital tied up in slow stock."
license: MIT
---

# Inventory ABC Reorder Planner

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read Shopify SKU inventory by location, confirmed incoming stock, item costs and the last 30 days of line sales through the connected Shopify plugin, connector or MCP. Use verified supplier lead times and inbound dates where the connection needs supplemental data.

Map the results to [the input contract](references/csv-formats.md) and write `tmp-input.csv` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.csv --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required CSV shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-inventory.csv --out ./out
```

### Review the output

Review the stockout dates against inbound schedules and use the reorder CSV for buyer sign-off.

## Deliverables

- `reorder-plan.csv` with stockout risk, reorder quantities and slow-stock exposure per SKU.
- `report.json` and `dashboard.html` with the ABC mix, top risks and clearance candidates.

## Boundaries

Use one snapshot date and one row per SKU or rerun independently by location. Purchase orders require buyer approval. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
