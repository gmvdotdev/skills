---
name: notes-app-native-hook-ad
description: "Generate viral Meta and TikTok iOS Notes-style native checklist ads with paper micro-texture, interactive-looking check circles, real product cutout overlay, and 1:1, 4:5, and 9:16 layouts."
license: MIT
---

# Notes App Native Hook Ad

Produce scroll-stopping native iOS Notes-style static ads that bypass banner blindness on Meta and TikTok while keeping 100% crisp typography, authentic product packaging fidelity, and zero external image API cost.

## YOU SAY

- `"Make a viral Notes app checklist ad for NORD Marine Collagen using ./nord-collagen.png in 1:1, 4:5, and 9:16."`
- `"Write a problem-solution Notes hook ad titled 'Things I stopped buying after 30' with 5 checklist items and our jar in the bottom right."`
- `"Customize the Notes app ad with --accent #1E4C7A and swap the timestamp and checklist bullets from ./hooks.json."`

## GOOD FIT / NOT FOR

- **Good fit:** Supplements, skincare, wellness, functional beverages, and DTC problem-solution hooks targeting cold Meta Feed and TikTok/Reels audiences.
- **Not for:** Formal Amazon A+ technical spec modules (use `amazon-aplus-comparison-kit` or `pdp-spec-dimension-card`).

## Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `folderLabel` | Top-left iOS back link | `Notes` | 16 |
| `timestamp` | Note date/time header | `Today at 8:14 AM` | 28 |
| `noteTitle` | Bold native hook title | `Things I stopped buying after 30:` | 46 |
| `item1`..`item3` | Crossed-out pain points | `Chalky collagen that clumps in iced coffee` | 54 each |
| `item4` | Highlighted product switch | `Switched to [[NORD Marine Peptides]] — dissolves clear` | 64 |
| `item5` | Authentic outcome check | `Finished jar #3 — skin & nails noticed by week 3` | 56 |
| `psNote` | Bottom-left P.S. proof note | `P.S. <2kDa wild Arctic peptides · 3rd-party COA tested.` | 64 |
| `productBadge` | Product cutout corner sticker | `10,000 MG · ZERO TASTE` | 24 |
| `ratingText` | Review proof line | `{{stars:4.8}} 4.8 · 2,765 Reviews` | 36 |
| `ctaLabel` | Action chip with price | `Try NORD · $54 ~~$68~~` | 28 |

## Workflow

### 1. Build multi-ratio HTML creatives

```sh
node scripts/create.mjs \
  --out ./out \
  --theme clinical-white \
  --accent "#1E4C7A" \
  --ratios 1:1,4:5,9:16 \
  --media product=/path/to/product.png
```

### 2. Render 2x PNG & WebP with layout-guard

```sh
node scripts/render.mjs --dir ./out
```

## Deliverables

- `index-1x1.html`, `index-4x5.html`, `index-9x16.html` (plus `index.html`)
- `build-manifest.json` with theme tokens and local media references
- Layout-guard verified 2x PNG and WebP files (0 overflows, 0 collisions, TikTok 9:16 safe zone clear)

## Boundaries

- Local offline HTML + Playwright rendering only; zero paid image APIs and zero remote requests.
- Ensure personal testimonial phrasing follows Meta and TikTok health/supplement advertising policies before publishing.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
