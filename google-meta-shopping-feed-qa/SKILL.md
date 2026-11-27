---
name: google-meta-shopping-feed-qa
description: "Audit a product feed for identifiers, editorial quality, availability, prices, secure URLs and categories. Use for a rejection risk report and normalized Google or Meta TSV review drafts."
license: MIT
---

# Google & Meta Shopping Feed QA

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read the target offers through a connected feed or catalog plugin, connector or MCP. Use the connected Shopify tools for product, variant, price, availability and landing-page data. Reconcile destination item IDs and categories against the actual feed when available.

Map the results to [the input contract](references/csv-formats.md) and write `tmp-input.csv` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.csv --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required CSV shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-shopping-feed.csv --out ./out
```

### Review the output

Inspect format changes and held offers, then verify landing-page parity and account requirements before submitting.

## Deliverables

- `cleaned-feed.tsv` for Google and `cleaned-meta-feed.tsv` for the supported Meta availability subset.
- `report.json` with row and field findings, plus `report.html` for review.

## Boundaries

Preserve item identifiers and verify GTIN and category with source records. Feed drafts exclude held offers. Review them as a staged export before replacing any active feed. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · Local Agent only
