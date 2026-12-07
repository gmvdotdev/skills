---
name: pdp-spec-dimension-card
description: "Create Apple/Muji-inspired product dimension and technical spec cards for PDP galleries (1:1) and Amazon A+ modules (970x600) with SVG measurement lines, parameter grids, and in-the-box checklists."
license: MIT
---

# PDP Spec & Dimension Card

Eliminate sizing uncertainty and reduce returns with industrial-design specification cards featuring architectural SVG dimension arrows, 6 structured hardware metric tiles, and an in-the-box inventory bar — rendered offline at 2x retina.

## YOU SAY

- `"Generate a Muji-style dimension and hardware spec card for PAWLO Smart Pet Feeder using ./pawlo-feeder.png in 1:1 and 970x600."`
- `"Create a PDP measurement graphic showing Height 318mm, Width 192mm, Depth 210mm, 6 technical spec tiles, and 4 in-the-box items."`
- `"Customize the PDP spec dimension card with --accent #3B7A69 and load specs from ./feeder-specs.json."`

## GOOD FIT / NOT FOR

- **Good fit:** Amazon secondary gallery images (`1:1` rendered at 2x = 2160×2160 zoom-ready), Amazon A+ technical modules (`970×600`), Shopify PDP info tabs, and electronics, appliances, furniture, or pet hardware listings.
- **Not for:** Lifestyle photography staging (use a Product Studio skill) or emotional cold-traffic social hooks (use `notes-app-native-hook-ad`).

## Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `modelEyebrow` | Brand + model code | `PAWLO · MODEL PF-04 PRO` | 28 |
| `headline` | Engineering sheet title | `Dimensions & Hardware Specs` | 36 |
| `certBadge` | Right compliance pill | `BPA-FREE · 304 STEEL` | 24 |
| `dimHeight` | Vertical height dimension | `318 mm (12.5")` | 18 |
| `dimWidth` | Horizontal width dimension | `192 mm (7.6")` | 18 |
| `dimDepth` | Depth callout badge | `D: 210 mm (8.3")` | 20 |
| `spec1Label`..`spec6Label` | Spec metric label | `HOPPER CAPACITY`, `PORTION ACCURACY` | 20 each |
| `spec1Value`..`spec6Value` | Primary metric figure | `4.0 L`, `±5 g`, `10 / day` | 14 each |
| `spec1Note`..`spec6Note` | Metric supporting detail | `~17 cups dry kibble` | 26 each |
| `boxTitle` | Bottom section label | `IN THE BOX` | 16 |
| `box1`..`box4` | Included items checklist | `Smart Feeder Base`, `304 Stainless Bowl` | 24 each |

## Workflow

### 1. Build 1:1 and 970x600 HTML spec sheets

```sh
node scripts/create.mjs \
  --out ./out \
  --theme amazon-clean \
  --accent "#3B7A69" \
  --ratios 1:1,970x600 \
  --media product=/path/to/product.png
```

### 2. Render 2x PNG & WebP with layout-guard

```sh
node scripts/render.mjs --dir ./out
```

## Deliverables

- `index-1x1.html` (PDP zoom-ready gallery card) and `index-970x600.html` (Amazon A+ technical module)
- `build-manifest.json` with dimensions, theme contrast data, and local media paths
- Layout-guard verified 2x PNG and WebP files (0 overflows, 0 collisions)

## Boundaries

- Zero external network requests and zero image-generation API costs.
- Verify physical measurements (mm/inches, weight, electrical ratings) against your factory spec sheet before publishing on Amazon or Shopify.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
