---
name: pdp-bundle-cross-sell-builder
description: "Generate a Shopify Online Store 2.0 bundle section, calculate tiered pricing and preview a product page with selectable add-ons. Use for product bundles and complementary cross-sells."
license: MIT
---

# PDP Bundle Cross-sell Builder

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read the main product and complementary variants through the connected Shopify plugin, connector or MCP. Use their actual SKUs, titles, colors and localized prices. Confirm the bundle selection and tier terms for the draft.

Map the results to [the input contract](references/bundle-config.md) and write `tmp-input.json` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.json --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required JSON shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-bundle-config.json --out ./out
```

### Review the output

Toggle the add-ons on desktop and mobile, then review the pricing matrix before copying the Liquid section to a theme draft.

## Deliverables

- `bundle-cross-sell.liquid` with Online Store 2.0 settings and complementary product blocks.
- `bundle-pricing.json` with all selection totals.
- `preview.html` with an interactive local product preview.

## Boundaries

Displayed savings are estimates. Configure real discount eligibility separately. The section links to complementary products and leaves cart changes to the host theme. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
