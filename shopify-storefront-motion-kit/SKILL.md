---
name: shopify-storefront-motion-kit
description: "Generate zero-layout-shift Shopify storefront animations, free-shipping progress bars, 3D hover product cards, and trust marquees with an automated motion accessibility audit."
license: MIT
---

# Shopify Storefront Motion Kit

Add smooth, modern storefront motion to your Shopify Online Store without slowing down pages or causing jarring layout jumps. This kit builds a ready-to-paste theme section with a tactile Add-to-Cart pulse, a live free-shipping progress bar, interactive product card hover swaps, and a smooth trust banner—then checks every animation rule for layout stability and reduced-motion accessibility before you publish.

## Workflow

### Path 1 · Connected Shopify plugin or MCP

Use the host’s authenticated read-only tools first. Read your store’s brand colors, market currency, country code, free-shipping threshold, featured products, and trust promises through the connected Shopify plugin, connector, or MCP. Confirm any visual preferences—such as card image ratio, shipping milestone copy, or reduced-motion policy—that the connection cannot verify directly.

Map the store settings to [the storefront motion contract](references/storefront-motion-contract.md) and write `tmp-motion-config.json` in a private local temporary directory. The agent prepares this file so the merchant never has to hand-edit theme code first. From the Skill directory, run the local generator with your temporary config path and a fresh output directory:

```sh
node scripts/run.mjs --input /path/to/tmp-motion-config.json --out ./out
```

To audit an existing theme stylesheet alongside the generated motion kit, pass `--audit-css`:

```sh
node scripts/run.mjs --input /path/to/tmp-motion-config.json --out ./out --audit-css /path/to/theme-animations.css
```

### Path 2 · Local config or bundled sample

If the host lacks a connected Shopify tool, or if you want to preview the full motion system before customizing your store settings, run the bundled `KOVA Studio` specialty coffee sample into a fresh output directory:

```sh
node scripts/run.mjs --input assets/sample-storefront-motion.json --out ./out
```

### Review and install on a draft theme

Open `preview.html` in any browser to test the Add-to-Cart pulse, free-shipping progress states, aspect-locked 3D product cards, and trust marquee across desktop and mobile sizes. Review `motion-audit.json` to confirm zero layout-shift violations and full reduced-motion coverage, then paste `gmv-storefront-motion.liquid` into a new section inside a **draft** Shopify Online Store 2.0 theme.

## Deliverables

- `gmv-storefront-motion.liquid` — Self-contained Shopify Online Store 2.0 section with customizable Theme Editor settings, 4 GPU-composited motion modules, under-3 KB progressive enhancement script, and full reduced-motion fallbacks.
- `motion-audit.json` — Automated layout-stability and accessibility report covering composited-only properties, reduced-motion coverage, card aspect-ratio locks, micro-interaction timing limits, shipping milestone math, and bundle byte budgets.
- `preview.html` — Offline interactive showcase and audit scorecard demonstrating every module and shipping threshold scenario with zero external dependencies.

## Boundaries

This kit produces read-only visual enhancements for Shopify Online Store 2.0 themes. It reads `cart.total_price` and market localization in Liquid for shipping progress display only and never modifies cart contents, live themes, orders, or store settings. Runs 100% locally with Node.js 20+ at $0 cost and zero external scripts. Always test the generated section on a duplicate or draft theme before publishing.

[Storefront motion contract](references/storefront-motion-contract.md) · [Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
