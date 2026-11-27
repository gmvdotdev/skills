---
name: checkout-trust-urgency-kit
description: "Build a Shopify cart or product-page trust section with accurate shipping progress, dispatch cutoff, return promises and payment badges. Use to preview delivery messaging before checkout."
license: MIT
---

# Checkout Trust & Urgency Kit

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read the intended market’s currency, shipping threshold, return terms, payment methods and product prices through the connected Shopify plugin, connector or MCP. Confirm the dispatch cutoff, business calendar and any other policy details the connection cannot verify.

Map the results to [the input contract](references/store-policy.md) and write `tmp-input.json` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.json --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required JSON shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-store-policy.json --out ./out
```

### Review the output

Verify the market, order cutoff and shipping progress against fulfillment rules on a draft theme.

## Deliverables

- `trust-urgency-strip.liquid` with cart/PDP section schema, payment icons and a native countdown.
- `shipping-policy.json` and responsive `preview.html` with scenario calculations.

## Boundaries

Only show explicit, verified policies and actual business cutoffs. Shopify checkout itself uses Checkout Extensibility. The supplied Liquid goes in the online store theme. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
