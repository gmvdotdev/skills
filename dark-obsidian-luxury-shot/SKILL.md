---
name: dark-obsidian-luxury-shot
description: "Stage luxury products on honed black obsidian and dark volcanic basalt with dramatic dual-side rim backlighting and warm amber-gold accents. Supports BYOK Gemini, OpenAI, and FAL APIs plus offline studio preview."
license: MIT
---

# Dark Obsidian Luxury Shot

Transform a flat product cutout into a dramatic low-key luxury still-life photograph — carved volcanic basalt and honed obsidian stone plinth, sculptural rim backlighting, subtle polished-stone mirror reflection, and restrained warm-gold micro-glow.

## When to Use

- Fine fragrance, scented candles, espresso hardware, horology, dark-bottle skincare, audio gear, and prestige DTC launches.
- High-contrast hero visuals for dark-theme storefronts, Meta retargeting ads, and premium gift guides.
- Production BYOK generation (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`) or deterministic `$0` offline studio staging preview (`--dry-run`).

## Workflow

### Path 1 · Live BYOK Image Generation (Gemini / OpenAI / FAL)

Pass your own API key in the local shell environment and run:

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

Run with `--dry-run` to produce `out/prompt-pack.json`, then supply its positive prompt, negative prompt, and label-lock rules alongside your product PNG to your client's native image generator.

### Path 3 · Offline Deterministic Studio Stage Preview (`--dry-run`)

Preview obsidian reflection optics, rim lighting balance, and 1:1 / 4:5 framing locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --media product=/path/to/your-product.png \
  --ratios 1:1,4:5 \
  --dry-run \
  --out ./out
```

## Deliverables

- `index-1x1.html` (and `index.html`) — Square `1:1` (`1080×1080`) obsidian luxury studio shot.
- `index-4x5.html` — Portrait `4:5` (`1080×1350`) high-contrast social/PDP editorial crop.
- `before.html` — Pixel-locked raw cutout baseline for interactive Before/After comparison.
- `prompt-pack.json` — Complete low-key lighting diagram, volcanic stone material spec, and label fidelity lock prompt.
- `byok-receipt.json` — Deterministic SHA-256 execution receipt.

## Boundaries

- Never commit or hardcode API keys; supply credentials strictly via local environment variables.
- Inspect dark-on-dark silhouette edge separation and front label typography before publishing live BYOK outputs.

[Photography & Lighting System](references/visual-system.md) · [Third-Party Notices](references/third-party-notices.md)
