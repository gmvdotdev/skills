---
name: sensory-texture-studio-shot
description: "Turn a plain white-background product photo into a warm tactile studio shot with sculpted cream smears on sunlit travertine stone while keeping your bottle shape and label sharp."
license: MIT
---

# Sensory Texture Studio Shot

Turn a flat white-background product photo into a rich tactile skincare or beverage studio photograph — glossy sculpted cream swirls wrapped around the hero jar on honed travertine stone, lit by warm morning sunlight with crisp packaging typography preserved intact.

## When to Use

- Product page hero galleries, sensory swatch callouts, and Before/After paid social creatives for barrier creams, serums, body butters, cleansers, supplements, and artisanal food or drink jars.
- Direct-to-consumer brands aiming for a Rhode, Glossier, or Summer Fridays tactile still-life look without hiring a cosmetic prop stylist or booking a macro tabletop shoot.
- Fast creative testing with your own Gemini, OpenAI, or FAL image API key, or instant `$0` local studio preview (`--dry-run`).

## Workflow

### Path 1 · Live Generation with Your Own Image API Key (Gemini / OpenAI / FAL)

Set your own provider API key in your local shell environment (no extra billing gateway or credits required) and run:

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini \
  --reference /path/to/your-product.png \
  --ratios 1:1,4:5 \
  --out ./out
```

Supported providers via `scripts/lib/byok-image.mjs`:
- `--provider gemini` — reads `GEMINI_API_KEY` (default `gemini-2.5-flash-image`).
- `--provider openai` — reads `OPENAI_API_KEY` (default `gpt-image-1` edit endpoint).
- `--provider fal` — reads `FAL_KEY` (default `fal-ai/flux-pro/kontext`).

Idempotent SHA-256 receipts (`out/byok-receipt.json`) prevent duplicate paid calls on identical inputs unless `--force` is passed.

### Path 2 · Client Native Image Tool

Run with `--dry-run` first to generate `out/prompt-pack.json`, then pass its structured `prompt`, `negativePrompt`, and `labelFidelityRules` directly to your chat assistant's native image generator alongside your product PNG.

### Path 3 · Offline Studio Stage Preview (`--dry-run`)

Preview framing, sunlit travertine composition, and 1:1 / 4:5 exports locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 1:1,4:5 \
  --dry-run \
  --out ./out
```

## Deliverables

- `index-1x1.html` (and `index.html`) — Square `1:1` (`1080×1080`) sensory cream macro studio shot.
- `index-4x5.html` — Portrait `4:5` (`1080×1350`) Meta/Shopify editorial crop.
- `cover.html` — Widescreen `16:10` (`1200×750`) soft-depth storefront hero cover.
- `before.html` — Pixel-locked white-background baseline for interactive Before/After comparison.
- `prompt-pack.json` — Complete 100mm macro camera, 4200K lighting, tactile cream-smear styling, and label-lock prompt spec.
- `byok-receipt.json` — Deterministic SHA-256 execution receipt (`dry-run`, `offline-sample`, or `live`).

## Boundaries

- Never hardcode API keys in files; pass credentials only via local environment variables for your chosen image provider.
- Visually verify brand typography, lid proportions, and label legibility on every live generated render before publishing to storefronts or ad accounts.

[Photography & Lighting System](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
