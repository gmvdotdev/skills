---
name: water-ripple-fresh-shot
description: "Stage beverages, hydrating skincare, and summer products in crystal-clear sunlit water ripples with shimmering underwater caustics and chilled condensation droplets. Supports BYOK Gemini, OpenAI, and FAL plus offline preview."
license: MIT
---

# Water Ripple Fresh Shot

Transform a flat product cutout into a sun-drenched commercial refreshment photograph — crystal turquoise shallow water ripples, sunlit caustic refraction bands, shimmering water reflection, and ice-cold condensation droplets.

## When to Use

- Functional beverages, sparkling tonics, hydration mixes, mineral sunscreens, watery gel creams, and summer DTC launches.
- High-CTR summer paid social creatives, TikTok Shop thumbnails, and Amazon storefront banners.
- Production BYOK generation (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`) or deterministic `$0` offline studio staging preview (`--dry-run`).

## Workflow

### Path 1 · Live BYOK Image Generation (Gemini / OpenAI / FAL)

Supply your chosen provider API key in the local shell environment and run:

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini \
  --reference /path/to/your-product.png \
  --ratios 1:1,4:5 \
  --out ./out
```

Supported providers via `scripts/lib/byok-image.mjs`:
- `--provider gemini` (`GEMINI_API_KEY`, default `gemini-2.5-flash-image`)
- `--provider openai` (`OPENAI_API_KEY`, default `gpt-image-1`)
- `--provider fal` (`FAL_KEY`, default `fal-ai/flux-pro/kontext`)

Idempotent SHA-256 receipts (`out/byok-receipt.json`) skip duplicate paid API calls unless `--force` is passed.

### Path 2 · Client Native Image Tool

Run with `--dry-run` to export `out/prompt-pack.json`, then pass its positive prompt, negative prompt, and label-lock rules alongside your product PNG into your chat client's native image generator.

### Path 3 · Offline Deterministic Studio Stage Preview (`--dry-run`)

Preview sunlit ripple geometry, waterline meniscus alignment, and 1:1 / 4:5 framing locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 1:1,4:5 \
  --dry-run \
  --out ./out
```

## Deliverables

- `index-1x1.html` (and `index.html`) — Square `1:1` (`1080×1080`) sunlit water ripple studio shot.
- `index-4x5.html` — Portrait `4:5` (`1080×1350`) summer social/PDP framing.
- `before.html` — Pixel-locked raw cutout baseline for interactive Before/After comparison.
- `prompt-pack.json` — Complete 5800K direct-sunlight optical spec, ripple & caustic directions, and label fidelity lock prompt.
- `byok-receipt.json` — Deterministic SHA-256 execution receipt.

## Boundaries

- Never commit or hardcode API keys; supply credentials strictly via local environment variables.
- Inspect beverage can typography, calorie/volume specs, and brand marks on any live BYOK output before publishing.

[Photography & Lighting System](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
