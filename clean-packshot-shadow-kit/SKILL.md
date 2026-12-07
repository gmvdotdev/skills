---
name: clean-packshot-shadow-kit
description: "Generate Amazon and Shopify compliant pure-white (#FFFFFF) studio packshots with 85% product occupancy and realistic multi-layer physical contact shadows. Runs 100% locally with zero API cost and full label fidelity."
license: MIT
---

# Clean Packshot Shadow Kit

Turn any transparent product cutout into marketplace-compliant pure-white (`#FFFFFF`) studio packshots with physically grounded multi-layer contact shadows — zero external image API keys, zero per-image fees, and 100% original label fidelity.

## When to Use

- Amazon Main Image compliance (`#FFFFFF` pure-white background, ≥ 85% frame fill, 2000×2000 px zoom master, zero overlay badges or text).
- Shopify, WooCommerce, and Google Shopping PDP hero packshots (`1:1` and `4:5` portrait).
- Batch normalizing raw studio cutouts or background-removed product photos so an entire SKU catalog shares consistent grounding shadows and margins.

## Workflow

### Step 1 · Prepare your transparent product cutout

Use a transparent PNG or WebP cutout of your product (`--media product=/path/to/item.png`). Original pixels, typography, and brand marks are preserved verbatim — no generative hallucination.

### Step 2 · Generate compliant packshot HTML & report

From this Skill directory, run:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 2000x2000,4:5 \
  --shadow studio \
  --fill 85 \
  --out ./out
```

Optional tuning flags:

- `--shadow soft|studio|crisp` — shadow falloff profile (`studio` default).
- `--fill <70-92>` — target visible product occupancy percentage (`85` default for Amazon compliance).
- `--light-dir center|left|right` — directional umbra bias (`left` default, simulating a 10 o'clock overhead softbox).
- `--polish <0-1>` — subtle studio tonal balance (`0.35` default; set `0` for untouched raw pixels).

### Step 3 · Render 2x/1x PNG & WebP deliverables locally

Use the bundled Playwright renderer (`scripts/lib/render-media.mjs`) or inspect `out/index-2000x2000.html`, `out/index-4x5.html`, and `out/before.html` in a browser. Every export canvas is pure `#FFFFFF` edge-to-edge and passes `layout-guard` bounds checks.

## Deliverables

- `index-2000x2000.html` (and `index.html`) — Amazon Main Image zoom master (`2000×2000`, pure `#FFFFFF`, 85% product fill, 3-layer physical contact shadow).
- `index-4x5.html` — Shopify / Meta PDP portrait packshot (`1080×1350`, `4:5`).
- `before.html` — Unpolished raw cutout baseline for Before/After QA comparison.
- `compliance-report.json` — Structured check of background hex (`#FFFFFF`), fill ratio, shadow layers, and output ratios.
- `build-manifest.json` — Asset manifest with injected product metadata.

## Boundaries

- Runs 100% locally with Node.js 20+ and Playwright; requires no external API keys or network calls.
- Does not perform background removal on cluttered photographs; supply a clean transparent cutout (`.png` / `.webp`) for best results.
- Review `compliance-report.json` and visually inspect margins before uploading to Amazon Seller Central or Shopify Admin.

[Visual & Compliance Specification](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
