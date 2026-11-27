---
name: abandoned-cart-lifecycle-kit
description: "Draft a three-touch abandoned checkout campaign with timed consent and purchase suppressions, platform email templates and an offline preview. Use for Shopify Messaging and Klaviyo recovery flows."
license: MIT
---

# Abandoned Cart Lifecycle Kit

## Workflow

### Path 1 · Connected plugin or MCP

Use the host’s authenticated read-only tools first. Read the relevant Shopify catalog and return policy through the connected Shopify plugin, connector or MCP. Use a connected Klaviyo tool for available campaign settings or offer terms. Confirm any missing brand copy, proof or incentive terms with the merchant. The draft configuration needs no live checkout or customer records.

Map the results to [the input contract](references/lifecycle-config.md) and write `tmp-input.json` in a private local temporary directory. The agent prepares this file, so the merchant can skip manual export and upload. From the Skill directory, run the command below with the actual temporary path and a fresh output directory.

```sh
node scripts/run.mjs --input /path/to/tmp-input.json --out ./out
```

### Path 2 · Local export or sample

If the host lacks a suitable connection, or for exports from Amazon, Etsy, TikTok Shop or WooCommerce, map a local CSV or JSON export to the required JSON shape and pass its path to the same runner. To try the Skill with sample data, run the bundled example in a fresh output directory.

```sh
node scripts/run.mjs --input assets/sample-cart-brand.json --out ./out
```

### Review the output

Read the flow timing from the trigger, confirm real offer eligibility and inspect all three messages on the target provider.

## Deliverables

- `flow-blueprint.json` with 1h, 24h and 72h trigger offsets, filters, and incentive gates.
- Three responsive emails for each of Shopify Messaging and Klaviyo.
- `preview.html` with an offline rendered email gallery.

## Boundaries

Use checkout events with a recovery URL and enforce consent, purchase, duplicate and offer gating before every send. Provide approved proof and terms. Run locally with Node.js 20+. Keep source files read-only, and review the drafts before publishing, importing or sending.

[Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
