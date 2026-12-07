---
name: brutalist-concrete-studio-shot
description: "Stage perfume, skincare, or home objects on a raw architectural concrete plinth with crisp diagonal window shadows and warm glass caustics while preserving your exact bottle and label."
license: MIT
---

# Brutalist Concrete Studio Shot

Elevate a plain white-background product photo into an Aesop or Le Labo gallery-grade architectural still life — raw pitted concrete corner plinth, crisp diagonal window-mullion sunlight shadows across a cool plaster wall, and luminous warm glass caustics beside the base with 100% label fidelity.

## When to Use

- Storefront hero photos, collection headers, and Before/After campaign creatives for niche fragrances, apothecary skincare, luxury candles, minimalist coffee hardware, and sculptural design objects.
- Quiet-luxury direct-to-consumer brands seeking gallery-grade brutalist concrete lighting without renting a daylight architectural loft or heavy stone plinths.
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

Preview framing, architectural concrete shadow geometry, and 1:1 / 4:5 exports locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 1:1,4:5 \
  --dry-run \
  --out ./out
```

## Deliverables

- `index-1x1.html` (and `index.html`) — Square `1:1` (`1080×1080`) brutalist concrete architectural studio shot.
- `index-4x5.html` — Portrait `4:5` (`1080×1350`) Meta/Shopify editorial framing.
- `cover.html` — Widescreen `16:10` (`1200×750`) soft-depth storefront hero cover.
- `before.html` — Pixel-locked white-background baseline for interactive Before/After comparison.
- `prompt-pack.json` — Complete 85mm architectural lens, 5200K window-shadow lighting, concrete material, and label-lock prompt spec.
- `byok-receipt.json` — Deterministic SHA-256 execution receipt (`dry-run`, `offline-sample`, or `live`).

## Boundaries

- Never hardcode API keys in files; pass credentials only via local environment variables for your chosen image provider.
- Visually verify cotton-paper label texture, bottle edges, and fine typography on every live generated render before publishing to storefronts or ad accounts.

[Photography & Lighting System](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
