---
name: product-anatomy-callout-ad
description: "Create luxury clinical skincare and product anatomy callout ads with 4 SVG pointer lines, ingredient data badges, studio halo lighting, and 1:1, 4:5, and 9:16 TikTok safe-zone layouts."
license: MIT
---

# Product Anatomy Callout Ad

Turn any transparent product cutout PNG into an editorial anatomy breakdown ad with 4 architectural SVG leader lines pointing to ingredients, hardware, or formula proofs — rendered offline at 2x retina with zero image-API fees.

## YOU SAY

- `"Build a clinical skincare product anatomy ad for SOLA Vitamin C Serum using ./sola-serum.png in 1:1, 4:5, and 9:16."`
- `"Generate a 4-point feature callout ad with SVG pointer lines highlighting our active ingredients, pH 3.4 formula, and UV amber glass."`
- `"Switch the anatomy callout creative to --theme obsidian-luxury with --accent #D4AF37 for our nighttime retinol serum."`

## GOOD FIT / NOT FOR

- **Good fit:** Skincare, supplements, electronics, and high-AOV DTC products where shoppers need visual ingredient or engineering breakdowns before clicking Add to Cart.
- **Not for:** Side-by-side competitor comparisons (use `meta-us-vs-them-ad-kit`) or multi-product bundles.

## Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `eyebrow` | Top clinical eyebrow | `CLINICAL FORMULATION · DERM TESTED` | 38 |
| `headline` | Editorial serif headline | `Anatomy of [[14-Day Glass Skin]]` | 48 |
| `callout1Tag`..`callout4Tag` | Monospace metric badge | `01 · DROPPER` / `15% L-AA` | 18 each |
| `callout1Title`..`callout4Title` | Callout card heading | `Precision Glass Pipette` | 26 each |
| `callout1Body`..`callout4Body` | Callout supporting copy | `Zero-waste measured 4-drop dosage` | 54 each |
| `stat1Value`..`stat3Value` | Bottom clinical metric | `94%`, `pH 3.4`, `4.9★` | 12 each |
| `stat1Label`..`stat3Label` | Bottom metric caption | `Visible glow in 14d` | 24 each |
| `ctaLabel` | Footer CTA button | `Shop SOLA · $68` | 22 |

## Workflow

### 1. Generate HTML variants

```sh
node scripts/create.mjs \
  --out ./out \
  --theme clinical-white \
  --accent "#C87D28" \
  --ratios 1:1,4:5,9:16 \
  --media product=/path/to/product.png
```

### 2. Render 2x PNG & WebP with layout-guard

```sh
node scripts/render.mjs --dir ./out
```

## Deliverables

- `index-1x1.html`, `index-4x5.html`, `index-9x16.html` (plus `index.html`)
- `build-manifest.json` with OKLab theme contrast metrics and media paths
- 2x retina PNG and WebP files verified by `layout-guard` (0 overflows, 0 collisions, TikTok 9:16 safe-zone clear)

## Boundaries

- Deterministic local rendering only; zero paid image-generation API calls and zero remote network requests.
- Verify all clinical percentages and dermatologist claims against your own study documentation before publishing ads.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
