---
name: pdp-cro-conversion-teardown
description: "Find what makes shoppers hesitate on a product page, then see which changes to test first and whether you have enough traffic to test them."
license: MIT
---

# Product Page Conversion Teardown

See where your product page makes it hard to buy. Get a scorecard for the page, a ranked list of changes to test, and an estimate of how long your traffic can support a test.

## Choose a starting point

### Path 1 · Use a connected store

Use a merchant-approved, read-only Shopify or WooCommerce connection to gather one product, the visible purchase options and supporting page content, and the last 30 days of aggregated visits, purchase rate, and average order value for the same product page. Save them using the [input contract](references/pdp-input-contract.md), then run the local review below. The [host guide](references/hosts.md) describes the connection and export paths.

### Path 2 · Use a local file

Run the review on a completed product page JSON file, an exported HTML snapshot, or the bundled skincare sample. Include JSON analytics with the snapshot to estimate test duration and sales upside. The HTML-only review shows which observations can be confirmed from the saved markup.

```sh
node scripts/run.mjs --input assets/sample-pdp-teardown.json --out ./out
```

Run from the skill directory with Node.js 20 or later. `--out` defaults to `./out`. Use a fresh output directory or one without the three report files. See `--help` for usage.

## What you get

- **`dashboard.html`** gives you a page score, seven areas to review, purchase funnel, test duration, and a ranked roadmap.
- **`cro-teardown.json`** records each observation, how it was verified, where shoppers may drop off, and which changes are easiest to try.
- **`ab-test-roadmap.csv`** gives you a spreadsheet-ready test backlog with success measures, safeguards, and modeled monthly sales upside for each idea.

The tests are ranked by estimated impact, confidence, and ease. Each sales range is a modeled estimate for a single change. When the traffic would take more than six weeks to support a split test, the report suggests making one change at a time and comparing similar periods.

## Privacy and read-only use

The local runner costs $0, reads a local file, and writes only the three local report files. It makes no network requests, executes no page code, and changes no store records. Use aggregated product and visit data and keep customer records and credentials out of the input. Review the roadmap before deciding whether to change the store.

For a review inside Shopify Admin, use the [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md).
