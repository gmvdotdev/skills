---
name: catalog-seo-rich-snippets-audit
description: "Audit normalized product records for SEO copy, identifiers, alt text and offer fields. Use for a catalog fix queue and Product JSON-LD prepared from factual listing data."
license: MIT
---

# Catalog SEO & Rich Snippets Audit

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read Shopify products, variants, SEO fields, media and market-specific offer data through the connected Shopify plugin, connector or MCP. Join each variant to its verified price, availability, canonical URL and image.

Map the results to [the input contract](references/csv-formats.md) and write `tmp-input.csv` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.csv --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required CSV shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-catalog.csv --out ./out
```

### Review the output

Resolve offer and identifier conflicts first, then review factual copy suggestions and validate the corresponding Product nodes in page context.

## Deliverables

- `seo-fixes.csv` describing field-level before, suggested and review state.
- `product-schema.jsonld` with eligible Product and Offer nodes.
- `report.json` and visual `report.html`.

## Boundaries

Use real product prices, images, availability and canonical links. Inspect your current markup to avoid duplicate Product entities. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
