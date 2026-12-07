---
name: five-star-social-proof-ad
description: "Create dark obsidian luxury 5-star review social-proof ads with spotlight product staging, verified buyer quote cards, limited-offer capsules, and 1:1, 4:5, and 9:16 TikTok safe-zone layouts."
license: MIT
---

# Five-Star Social Proof Ad

Turn your highest-converting verified customer review into a dramatic dark-mode spotlight ad featuring 5-star social proof, authority quote typography, hardware specs, and a high-contrast limited-time offer capsule — zero image API cost.

## YOU SAY

- `"Build a dark tech 5-star review ad for AURA Studio One headphones using ./aura-headphones.png in 1:1, 4:5, and 9:16."`
- `"Generate a social-proof Meta ad with our best 5-star customer quote, $80 off capsule, and obsidian-luxury theme with --accent #6366F1."`
- `"Swap the quote, reviewer name, and offer price in the 5-star social proof ad using --data ./review.json."`

## GOOD FIT / NOT FOR

- **Good fit:** Retargeting ads, mid-funnel trust builders, consumer tech, audio, watches, coffee gear, and luxury DTC brands showcasing real 5-star customer reviews.
- **Not for:** Clinical white-background Amazon main images (use a packshot skill) or multi-SKU comparison tables (use `amazon-aplus-comparison-kit`).

## Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `ratingBadge` | Top star + review count pill | `{{stars:4.9}} 4.9 · 4,180 Verified Reviews` | 42 |
| `offerCapsule` | Top-right limited discount pill | `SAVE $80 · LIMITED DROP` | 26 |
| `quoteHeadline` | Bold pull-quote headline | `"Silenced a 12-hour Tokyo flight completely."` | 54 |
| `quoteBody` | Supporting review excerpt | `Zero ear fatigue, studio-grade bass clarity, and I still had 42 hours of battery left.` | 120 |
| `reviewerName` | Verified buyer attribution | `Marcus T. · Verified Buyer · Studio One ANC` | 48 |
| `spec1`..`spec3` | Hardware trust micro-pills | `48dB Adaptive ANC`, `60H Battery`, `40mm Beryllium` | 20 each |
| `productName` | Product title above price | `AURA Studio One ANC` | 28 |
| `priceText` | Offer price + strikethrough | `$349 ~~$429~~` | 20 |
| `ctaLabel` | Primary action button | `Claim $80 Off ->` | 22 |

## Workflow

### 1. Build multi-ratio HTML creatives

```sh
node scripts/create.mjs \
  --out ./out \
  --theme obsidian-luxury \
  --accent "#6366F1" \
  --ratios 1:1,4:5,9:16 \
  --media product=/path/to/product.png
```

### 2. Render 2x PNG & WebP with layout-guard

```sh
node scripts/render.mjs --dir ./out
```

## Deliverables

- `index-1x1.html`, `index-4x5.html`, `index-9x16.html` (plus `index.html`)
- `build-manifest.json` with theme contrast checks and local media references
- Layout-guard verified 2x PNG and WebP files (0 overflows, 0 collisions, TikTok 9:16 safe zone clear)

## Boundaries

- Runs 100% locally with zero paid image-generation APIs and zero network calls.
- Only publish genuine customer reviews and accurately reflect your live offer terms and compare-at pricing.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
