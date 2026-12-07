---
name: minimal-bathroom-skincare-shot
description: "Stage skincare and body-care products on a Nordic microcement bathroom vanity with diffused 5400K north-window daylight, fluted glass architecture, and fresh water droplets. Supports BYOK Gemini, OpenAI, and FAL plus offline preview."
license: MIT
---

# Minimal Bathroom Skincare Shot

Transform a flat product cutout into a serene Scandinavian skincare campaign photograph — smooth warm-stone microcement vanity, diffused north-window daylight, softly blurred fluted-glass shower architecture, and crisp micro water droplets.

## When to Use

- Cleansers, mineral sunscreens, moisturizers, serums, body washes, and clean-beauty DTC hero visuals.
- PDP lifestyle gallery frames, Meta/TikTok skincare ads, and Sephora-grade minimal editorial imagery.
- Production BYOK generation (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`) or deterministic `$0` offline studio staging preview (`--dry-run`).

## Workflow

### Path 1 · Live BYOK Image Generation (Gemini / OpenAI / FAL)

Supply your chosen provider API key via local environment variable and run:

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

Idempotent SHA-256 receipts (`out/byok-receipt.json`) prevent redundant paid calls unless `--force` is passed.

### Path 2 · Client Native Image Tool

Run with `--dry-run` to export `out/prompt-pack.json`, then pass its positive prompt, negative prompt, and label-lock rules alongside your product PNG into your chat client's native image generator.

### Path 3 · Offline Deterministic Studio Stage Preview (`--dry-run`)

Preview Nordic vanity composition, north-window softbox shadows, and water droplet placement locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 1:1,4:5 \
  --dry-run \
  --out ./out
```

## Deliverables

- `index-1x1.html` (and `index.html`) — Square `1:1` (`1080×1080`) Nordic microcement skincare studio shot.
- `index-4x5.html` — Portrait `4:5` (`1080×1350`) Meta/Shopify editorial framing.
- `before.html` — Pixel-locked raw cutout baseline for interactive Before/After comparison.
- `prompt-pack.json` — Complete 5400K north-window lighting diagram, microcement surface spec, and label lock rules.
- `byok-receipt.json` — Deterministic SHA-256 execution receipt.

## Boundaries

- Never commit or hardcode API keys; supply credentials strictly via local environment variables.
- Visually verify SPF values, active ingredient claims, and brand wordmarks on live AI-generated renders before publishing.

[Photography & Lighting System](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
