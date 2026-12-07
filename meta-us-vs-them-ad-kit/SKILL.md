---
name: meta-us-vs-them-ad-kit
description: "Generate high-converting Us vs Them static ad creatives for Meta and TikTok across 1:1, 4:5, and 9:16 ratios with product cutouts, contact shadows, OKLab theming, and layout-guard checks."
license: MIT
---

# Meta Us vs Them Ad Kit

Build crisp, deterministic side-by-side comparison static ads (`Our Brand` vs `Ordinary Alternatives`) using your real product cutout PNG, zero image-generation API cost, and automated Playwright layout-guard verification.

## YOU SAY

- `"Make a Meta Us vs Them static ad for my KINETIC bottle using ./bottle.png in 1:1, 4:5, and 9:16 with accent #2F6F5E."`
- `"Generate a 4:5 Facebook comparison ad contrasting our ceramic bottle against ordinary metal tumblers with 5 bullet pairs and a $44 offer bar."`
- `"Re-skin the Us vs Them comparison ad with --theme clinical-white and --accent #1E4C7A for our new supplement bottle."`

## GOOD FIT / NOT FOR

- **Good fit:** Cold-traffic Meta Feed (1:1, 4:5), Instagram Stories & TikTok (9:16 safe-zone compliant), retargeting objection busters, and direct product-feature comparisons where legible typography and 100% label fidelity matter.
- **Not for:** Photorealistic lifestyle background generation (use a studio staging skill instead) or animated video reels (use a promo video skill instead).

## Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `eyebrow` | Top pill label | `SIDE-BY-SIDE UPGRADE` | 28 |
| `headline` | Hero display title (supports `[[highlight]]`) | `Why 5,300+ Ditched [[Metallic Tumblers]]` | 54 |
| `brandName` | Winning column header | `KINETIC AERO-24` | 22 |
| `competitorName` | Competitor column header | `ORDINARY BOTTLES` | 22 |
| `usPoint1`..`usPoint5` | Brand advantage points | `Ceramic-lined steel — pure taste` | 42 each |
| `themPoint1`..`themPoint5` | Competitor pain points | `Raw metal aftertaste on every sip` | 42 each |
| `productBadge` | Hero spotlight tag | `24H ICE COLD` | 18 |
| `ratingText` | Star & review social proof | `{{stars:4.9}} 4.9 · 5,340 Reviews` | 36 |
| `priceText` | Current + compare-at price | `$44 ~~$54~~` | 20 |
| `ctaSub` | Bottom trust micro-copy | `30-Day Pure-Taste Guarantee · Free US Shipping` | 52 |
| `ctaLabel` | Primary action pill | `Shop KINETIC ->` | 20 |

## Workflow

### 1. Build multi-ratio HTML creatives

Run `scripts/create.mjs` from the skill directory. Pass your transparent product PNG via `--media product=...` and customize slots via `--data` or `--set`:

```sh
node scripts/create.mjs \
  --out ./out \
  --theme bold-dtc \
  --accent "#2F6F5E" \
  --ratios 1:1,4:5,9:16 \
  --media product=/path/to/product.png \
  --set headline="Why 5,300+ Ditched [[Metallic Tumblers]]" \
  --set ctaLabel="Shop KINETIC ->"
```

### 2. Render 2x retina PNG & WebP with layout-guard

```sh
node scripts/render.mjs --dir ./out
```

The renderer checks every ratio for text overflow, bounding-box collisions, and TikTok 9:16 safe-zone clearance (bottom 18%, right 15%) before saving 2x PNG and WebP files.

## Deliverables

- `index-1x1.html`, `index-4x5.html`, `index-9x16.html` (plus `index.html` alias for the first ratio)
- `build-manifest.json` with theme contrast metrics, ratios, and injected local media paths
- Rendered 2x PNG and WebP exports (`out/renders/*.png`, `out/renders/*.webp`) when `scripts/render.mjs` is executed

## Boundaries

- Zero external network calls and zero paid image APIs. All fonts use local system stacks and all product assets stay on your machine.
- Keep copy within the character limits above to maintain scannability and pass `layout-guard` without shrinking headlines.
- Review comparative claims for compliance with Meta and TikTok advertising policies before launching paid campaigns.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
