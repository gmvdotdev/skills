---
name: amazon-aplus-comparison-kit
description: "Generate pixel-exact Amazon A+ Standard (970x600) and Premium (1464x600) brand comparison matrix banners with dark luxury product staging, structured spec columns, and layout-guard checks."
license: MIT
---

# Amazon A+ Comparison Kit

Produce pixel-accurate Amazon Brand Registry A+ comparison matrix modules in both **Standard (`970×600`)** and **Premium (`1464×600`)** dimensions using your real product cutout PNG and deterministic offline rendering.

## YOU SAY

- `"Generate Amazon A+ 970x600 and 1464x600 comparison banners for KOVA Nomad Bar espresso maker using ./kova-espresso.png."`
- `"Build an Amazon A+ comparison matrix contrasting our 20-bar portable espresso maker against hand-pump presses and hotel pod brewers."`
- `"Re-theme the Amazon A+ comparison kit with --accent #C99649 and load our 5 spec rows from ./kova-matrix.json."`

## GOOD FIT / NOT FOR

- **Good fit:** Amazon Brand Registry A+ Standard (`970×600`) and Premium (`1464×600`) comparison modules, Shopify PDP comparison banners, and high-ticket hardware/appliance listings.
- **Not for:** Vertical 9:16 TikTok/Reels feed ads (use `meta-us-vs-them-ad-kit` or `five-star-social-proof-ad`).

## Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `brandEyebrow` | Hero dark-panel brand tag | `KOVA · NOMAD BAR` | 24 |
| `heroTitle` | Dark panel display headline | `20-Bar Cafe Crema. Zero Outlets.` | 38 |
| `heroSub` | Rating / proof footer line | `{{stars:4.8}} 4.8 · 1,290 Reviews` | 36 |
| `matrixEyebrow` | Matrix top section kicker | `TECHNICAL COMPARISON` | 26 |
| `matrixTitle` | Matrix heading | `Why Nomad Bar Outperforms Portable Brewers` | 48 |
| `colUsName`, `colAlt1Name`, `colAlt2Name` | Column headers | `KOVA Nomad Bar`, `Hand-Pump Press`, `Travel Pod Brewer` | 22 each |
| `colUsPrice`, `colAlt1Price`, `colAlt2Price` | Reference column prices | `$169`, `$79`, `$129` | 12 each |
| `row1Label`..`row5Label` | Spec dimension names | `Extraction Pressure`, `Self-Heating` | 22 each |
| `row1Us`..`row5Us` | Featured item values | `20-Bar CNC Pump`, `180s to 93°C` | 24 each |
| `row1Alt1`..`row5Alt2` | Alternative column values | `9-Bar Manual`, `Needs Boiling Water` | 24 each |
| `pillar1Title`..`pillar3Title` | Premium 1464x600 highlight cards | `True 20-Bar Crema` | 26 each |
| `pillar1Body`..`pillar3Body` | Premium 1464x600 card descriptions | `CNC stainless pump extracts dense golden crema.` | 68 each |

## Workflow

### 1. Build 970x600 and 1464x600 HTML modules

```sh
node scripts/create.mjs \
  --out ./out \
  --theme amazon-clean \
  --accent "#C99649" \
  --ratios 970x600,1464x600 \
  --media product=/path/to/product.png
```

### 2. Render 2x PNG & WebP with layout-guard

```sh
node scripts/render.mjs --dir ./out
```

## Deliverables

- `index-970x600.html` (Amazon A+ Standard) and `index-1464x600.html` (Amazon A+ Premium)
- `build-manifest.json` with exact pixel dimensions and theme contrast validation
- Layout-guard verified PNG and WebP modules ready for Seller Central upload

## Boundaries

- Zero external image APIs or network calls; renders strictly offline with Playwright.
- Avoid prohibited Amazon A+ claims (such as time-sensitive promo discounts, warranty guarantees, or shipping claims) when customizing copy for Seller Central submission.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
