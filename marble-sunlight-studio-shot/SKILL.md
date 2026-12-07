---
name: marble-sunlight-studio-shot
description: "Stage products on honed Roman travertine marble bathed in 3800K afternoon venetian-blind sunlight and warm glass caustics. Supports BYOK Gemini, OpenAI, and FAL image APIs plus an offline deterministic studio preview."
license: MIT
---

# Marble Sunlight Studio Shot

Transform a flat product cutout into an editorial Mediterranean afternoon tabletop photograph — honed Roman travertine stone, warm limewash plaster, crisp louvered venetian-blind sunlight shafts, and physically grounded amber-tinted cast shadows.

## When to Use

- Hero PDP imagery and Paid Social Before/After creatives for skincare, serums, botanical beauty, fragrances, ceramics, and artisanal home goods.
- Brand campaigns seeking warm golden-hour editorial luxury without booking a daylight studio or marble set.
- Fast creative testing via BYOK (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `FAL_KEY`) or zero-cost offline studio previews (`--dry-run`).

## Workflow

### Path 1 · Live BYOK Image Generation (Gemini / OpenAI / FAL)

Set your own provider API key in the local shell environment (no GMV billing gateway or credits required) and run:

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

Run with `--dry-run` first to generate `out/prompt-pack.json`, then pass its structured `prompt`, `negativePrompt`, and `labelFidelityRules` directly to your chat client's native image generator alongside your product PNG.

### Path 3 · Offline Deterministic Studio Stage Preview (`--dry-run`)

Preview framing, sunlit venetian-blind shadow geometry, and travertine composition offline at `$0` API cost:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 1:1,4:5 \
  --dry-run \
  --out ./out
```

## Deliverables

- `index-1x1.html` (and `index.html`) — Square `1:1` (`1080×1080`) travertine sunlight studio shot.
- `index-4x5.html` — Portrait `4:5` (`1080×1350`) Meta/Shopify editorial framing.
- `before.html` — Pixel-locked raw cutout baseline for interactive Before/After comparison.
- `prompt-pack.json` — Complete camera, 3800K lighting, travertine material, and label-lock prompt spec.
- `byok-receipt.json` — Deterministic SHA-256 execution receipt (`dry-run`, `offline-sample`, or `live`).

## Boundaries

- Never hardcode API keys in files; pass credentials only via local environment variables for your chosen BYOK provider.
- Visually verify brand typography and label legibility on any live AI-generated render before publishing to storefronts or ad accounts.

[Photography & Lighting System](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
