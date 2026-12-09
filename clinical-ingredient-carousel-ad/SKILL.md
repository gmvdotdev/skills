---
name: clinical-ingredient-carousel-ad
description: "Turn one product photo and 3 active ingredients into studio-grade clinical proof static ads across 1:1, 4:5, and 9:16 placements with brand-color theming and zero API cost."
license: MIT
---

# Clinical Ingredient & 3-Reasons-Why Ad

Build high-trust, lab-grade static ad creatives pairing your untouched product photo with 3 numbered active-ingredient proof cards, an active concentration badge, a dermatologist and lab proof bar, and a grounded offer CTA across `1:1`, `4:5`, and `9:16` placements — 100% locally at `$0` per render.

## YOU SAY

- `"Create a Clinical Ingredient 3-Reasons-Why ad for our SOLA Vitamin C serum using ./sola-serum.png in 1:1, 4:5, and 9:16 with brand accent #0F766E."`
- `"Re-skin the clinical ingredient ad for our NORD Marine Collagen tub using ./nord-collagen.png with --theme clinical-white and --accent #1E4C7A and update the 3 active callouts."`
- `"Make a New Year Reset wellness static ad in --theme warm-editorial with --accent #9A4E2E highlighting our 3 clinical ingredients and 60-day guarantee."`

## GOOD FIT / NOT FOR

- **Good fit:** Skincare serums, SPF fluids, marine collagen, supplements, functional beverages, and New Year Reset or evergreen prospecting ads on Meta Feed (`1:1`), Instagram Portrait (`4:5`), and TikTok / Reels (`9:16`) where science-backed clarity and razor-sharp packaging labels drive clicks.
- **Not for:** Photorealistic lifestyle scene generation (use a studio photo skill instead) or talking-head video commercials (use a promo video skill instead).

## Theme Presets & Brand Color Theming

Pass any store brand color via `--accent "#RRGGBB"` to automatically generate a perceptually balanced color ramp with accessible text contrast, paired with one of 5 e-commerce theme presets:

- `clinical-white` (default) — crisp laboratory white & slate surfaces for skincare and supplements
- `warm-editorial` — warm cream apothecary paper for clean beauty and botanical wellness
- `bold-dtc` — high-energy off-white with punchy contrast for direct-response offers
- `obsidian-luxury` — deep charcoal luxury finish for prestige serums and clinical devices
- `amazon-clean` — bright conversion-focused neutral canvas for marketplace-style clarity

## Customizable Slots & Character Limits

| Slot Key | Role | Default Example | Max Chars |
| --- | --- | --- | --- |
| `eyebrow` | Top spec tag | `CLINICAL FORMULA BREAKDOWN` | 30 |
| `activeBadge` | Active % concentration pill | `15% L-ASCORBIC + 0.5% FERULIC` | 32 |
| `headline` | Main display title (supports `[[highlight]]`) | `3 Clinical Reasons Skin Looks [[Brighter in 14 Days]]` | 56 |
| `productName` | Hero product title | `SOLA Cellular Vitamin C` | 28 |
| `productMeta` | Formula spec & size | `pH 3.4 Stabilized · 30 mL Amber Glass` | 40 |
| `ratingText` | Star rating & review count | `{{stars:4.9}} 4.9 · 2,418 Reviews` | 36 |
| `priceText` | Price + compare-at price (`~~$84~~`) | `$68 ~~$84~~` | 20 |
| `reason1Num`..`reason3Num` | Numbered callout index | `01`, `02`, `03` | 4 |
| `reason1Dose`..`reason3Dose` | Active dosage or proof badge | `15% ACTIVE`, `0.5% SYNERGY`, `pH 3.4 LAB` | 16 |
| `reason1Title`..`reason3Title` | Ingredient or benefit heading | `Stabilized L-Ascorbic Acid` | 30 |
| `reason1Desc`..`reason3Desc` | Concise 1–2 line clinical proof | `Pure clinical-grade Vitamin C targets dullness and uneven tone without oxidizing.` | 92 |
| `labProof1`..`labProof3` | 3-item dermatologist & lab proof strip | `94% saw brighter skin in 14d` | 32 each |
| `ctaSub` | Guarantee & shipping trust line | `60-Day Visible Glow Guarantee · Free US Shipping` | 52 |
| `ctaLabel` | Primary action button | `Shop SOLA →` | 20 |

## Workflow

### 1. Build multi-ratio HTML ad creatives

Run `scripts/create.mjs` from the skill directory. Pass your transparent product cutout PNG via `--media product=...` and customize brand color, preset, or copy slots via `--accent`, `--theme`, `--data`, or `--set`:

```sh
node scripts/create.mjs \
  --out ./out/clinical-ad \
  --theme clinical-white \
  --accent "#0F766E" \
  --ratios 1:1,4:5,9:16 \
  --media product=/path/to/your-product.png \
  --set headline="3 Clinical Reasons Skin Looks [[Brighter in 14 Days]]" \
  --set ctaLabel="Shop SOLA →"
```

### 2. Render crisp 2x retina PNG and WebP ad images

```sh
node scripts/render.mjs --dir ./out/clinical-ad
```

Every output size is automatically checked for text clipping, element overlaps, and TikTok `9:16` caption and button safe areas before saving high-resolution PNG and WebP files.

## Deliverables

- `index-1x1.html`, `index-4x5.html`, `index-9x16.html` (plus `index.html` alias for the first size)
- `build-manifest.json` with resolved brand palette contrast checks, sizes, and local media paths
- Rendered 2x PNG and WebP exports (`out/renders/ad-1x1.webp`, `ad-4x5.webp`, `ad-9x16.webp`) when `scripts/render.mjs` is run

## Boundaries

- **100% Local & Zero API Cost**: No paid image API keys, no remote network requests, and no cloud uploads. Your product photography stays on your computer.
- **Label Fidelity Preserved**: Displays your original product image untouched so bottle typography and ingredient labels remain razor sharp.
- **Compliance Reminder**: Verify clinical percentages, study sample sizes, and structure-function claims against Meta, TikTok, and regional advertising guidelines before launching paid campaigns.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
