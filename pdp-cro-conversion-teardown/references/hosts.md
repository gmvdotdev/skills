# Host setup

## Connected Shopify or WooCommerce

Use a merchant-approved Shopify or WooCommerce plugin or MCP connection only if the host exposes the necessary read-only tools. Ask for one product, variants and availability, merchant-facing purchase terms, public product page evidence, and aggregate product-page analytics. Use the same product, market and 30-day window across the export. Verify that the price and average order value are in USD. Keep any credentials inside the host connection and omit customer and order identifiers.

Where the connection supplies catalog data without storefront layout, capture a local page snapshot and review the page in a browser. Capture mobile behavior, performance measurements, and review data separately where the store reports them. Catalog entries establish what exists. The saved page or manual review establishes where shoppers can see it. Record unavailable items as unknown.

Map findings to `product`, `analytics`, and `signals` in the [input contract](pdp-input-contract.md). Save the snapshot locally and run the skill with the local Node.js command. No connection is needed for that step. When a connection is unavailable, use an exported file or the included sample.

## Local agent or terminal

Use Node.js 20+ and a local filesystem. From the skill directory, run:

```sh
node scripts/run.mjs --input /path/to/product-page.json --out ./out
```

Replace the input with a local `.html` or `.htm` export for markup-only review. Open `dashboard.html` in a browser and import `ab-test-roadmap.csv` into a spreadsheet.

## Shopify Sidekick

Use the [Prompt Edition](sidekick-prompt.md) within Shopify Admin for a read-only summary. For the downloadable reports, use the local runner with the snapshot you prepared from your observations.
