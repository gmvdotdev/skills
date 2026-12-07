---
name: unhinged-review-viral-ad
description: Turn a witty 1-star plot-twist customer review and your real product photo into a high-contrast Swiss editorial static ad across 1:1, 4:5, and 9:16 placements.
license: MIT
---

# Unhinged Review Viral Ad

Create scroll-stopping pattern-interrupt static ads inspired by top-performing deadpan customer review creatives. Pairs warm Swiss editorial paper, oversized high-contrast quote typography, a tongue-in-cheek `1-STAR REVIEW (SORT OF)` badge, your real product photo, and a restrained bottom CTA bar across `1:1`, `4:5`, and `9:16` sizes.

## When to use

- Running cold-traffic Meta Feed, Instagram Portrait, Facebook Stories, and TikTok static image ads designed to break banner blindness.
- Testing humorous "complaints that are actually compliments" hooks for skincare, coffee, beverages, snacks, candles, supplements, or everyday essentials.

## Quick start

1. Build multi-ratio HTML creatives (`1:1`, `4:5`, and `9:16`):

```bash
node scripts/create.mjs \
  --out ./out/unhinged-review \
  --theme editorial-ecru \
  --accent "#C83E2B" \
  --ratios 1:1,4:5,9:16 \
  --media product=./your-product.png \
  --set quote="“Worst purchase I made all year — [[my partner stole all 3 bottles]].”" \
  --set ctaLabel="Try It Yourself →"
```

2. Render crisp 2x retina PNG and WebP ad images:

```bash
node scripts/render.mjs --dir ./out/unhinged-review
```

## Customizable text slots (`references/defaults.json`)

- `reviewBadge`: Deadpan star-rating badge (e.g. `★☆☆☆☆  1-STAR REVIEW (SORT OF)`)
- `verifiedStamp`: Editorial verification stamp (e.g. `VERIFIED BUYER`)
- `quote`: Oversized plot-twist customer quote (supports `[[highlight]]`)
- `reviewer`: Reviewer name and cheeky postscript
- `actualRating`: Real store average rating callout (e.g. `ACTUAL RATING · 4.9★ (2,418)`)
- `productTitle`: Product name beside the real photo
- `productSub`: Short selling point or pack detail
- `priceText`: Price and compare-at price (supports `~~$84~~`)
- `brandFooter`: Restrained brand name + shipping guarantee
- `ctaLabel`: Clean rectangular CTA button text

## Guardrails

- Runs 100% locally with zero network requests and zero image-generation fees.
- Displays your real product photo untouched so packaging and label text stay razor sharp.
- Vertical `9:16` automatically keeps all text, product framing, and CTA bars clear of TikTok and Reels bottom captions and right-side icons.
- See `references/hosts.md` and `references/third-party-notices.md` for local host setup and license terms.
