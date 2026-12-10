---
name: ai-creator-reaction-hook-video
description: "Generate a reusable 6-panel AI creator turnaround sheet and a 5-second smartphone selfie reaction hook stitched into a 10-second vertical DTC product ad."
license: MIT
---

# AI Creator Reaction Hook Video

Generate a reusable 6-panel AI creator turnaround sheet and a 5-second authentic smartphone selfie reaction hook stitched directly into a 10-second vertical DTC product ad with natural stereo voice audio, synced captions, and an auditable cost receipt. This 100% free, open-source MIT skill locks your creator's face, natural skin texture, freckles, hair, and wardrobe across campaigns so you can launch scroll-stopping TikTok, Instagram Reels, and YouTube Shorts ads for any physical product without plastic sheen or $1,000+ creator retainers.

## YOU SAY

- `"Create an AI creator reaction hook video for our SOLA Vitamin C Serum using ./sola-serum.png with the jaw-drop-discovery archetype."`
- `"Reuse ./out/character-sheet.png to generate a 5-second skeptical-to-sold reaction hook for our new mineral sunscreen without paying for Stage 1 again."`
- `"Stitch my 5-second reaction clip ./reaction.mp4 with my filmed product B-roll ./product.mp4 into a 10-second vertical ad with synced mobile captions."`

## When to Use

- High-velocity paid social testing on TikTok Ads, Instagram Reels, YouTube Shorts, and Meta Advantage+ where an instant 0.5-second human reaction lifts 3-second thumb-stop rates.
- Beauty and skincare, supplements, consumer tech gadgets, and home-living brands that need a consistent brand creator reusable across dozens of product launches.
- Zero-license creative workflows: preview the full 3-stage output offline with bundled sample assets at `$0`, stitch your own filmed phone clips (`--clip` + `--broll-clip`), or generate live using your own API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom `openai-compatible` endpoint via `IMAGE_API_KEY` / `VIDEO_API_KEY` + base URL).

## 5 Built-In E-Commerce Reaction Archetypes

Pass `--archetype <id>` to switch the opening 0.5-second micro-expression, body language, and spoken reaction line:

1. `jaw-drop-discovery` *(default)* — Instant wide-eyed disbelief with hand rising toward mouth and forehead discovering a breakout product.
2. `skeptical-to-sold` — Furrowed-brow skepticism in the opening second flipping suddenly into wide-eyed delight.
3. `wait-what-price` — Rapid double-take checking the screen or price tag and snapping back to lens in disbelief.
4. `quiet-obsessed` — Suppressed knowing smile and emphatic head nod for word-of-mouth best-friend credibility.
5. `pov-problem-shock` — Authentic startled reaction seeing an everyday routine mistake or pain-point contrast.

## How to Generate Your Creator & Ad

### Option 1 · Run All 3 Stages Live with Your Own API Key

Set `GEMINI_API_KEY` (default tier-1 provider: `--image-provider gemini` with `gemini-2.5-flash-image` for the 6-panel turnaround sheet + `--provider gemini-veo` with `veo-2.0-generate-001` for both 5-second vertical clips) and drop in your product photo:

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --image-provider gemini \
  --product /path/to/your-product.png \
  --archetype jaw-drop-discovery \
  --set brand="SOLA" \
  --set productName="Cellular 15% Vitamin C + Ferulic Serum" \
  --set hook="Wait—no way this actually worked on the very first try..." \
  --set benefit="Two drops of SOLA Vitamin C every morning—my skin looks completely awake." \
  --out ./out
```

Supported providers via `scripts/lib/byok-image.mjs` and `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini (`--image-provider gemini`, `--provider gemini-veo`, default priority #1).
- `OPENAI_API_KEY` — OpenAI (`--image-provider openai`, `--provider openai-sora`).
- `FAL_KEY` — FAL (`--image-provider fal`, `--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- Optional custom endpoint (`--provider openai-compatible` / `--image-provider openai-compatible`): supply `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` (and `IMAGE_API_KEY` + `IMAGE_API_BASE_URL`).

Measured single-run API cost benchmark on a metered OpenAI-compatible gateway (verified in `assets/cost-receipt.json`, MIT skill license fee `$0.00`):
- **Stage 1 (`character-sheet.png`, `gemini-3-pro-image`)**: `$0.09` — reusable across all future products.
- **Stage 2 (`reaction-hook-5s.mp4`, `gemini-omni-1.2-flash`, 5s 720p 9:16)**: `$0.30` (`$0.39` total with `--hook-only`).
- **Stage 3 (`product-broll-5s.mp4` -> `full-ad-10s.mp4`, 5s 720p 9:16)**: `$0.30` (`$0.69` total for the complete 3-stage 10s stitched DTC ad; `$0.60` on future SKUs when reusing `--sheet`).

### Option 2 · Reuse Your Creator Across New Products (`--sheet`) or Generate Hook Only (`--hook-only`)

Keep the exact same brand creator across your entire product catalog and skip Stage 1 image spend:

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --sheet ./out/character-sheet.png \
  --product /path/to/next-sku.png \
  --archetype skeptical-to-sold \
  --out ./out-sku-2
```

Add `--hook-only` if you only want the standalone 5-second smartphone selfie reaction hook to pair with your own video editor.

### Option 3 · Stitch Your Own Clips (`--clip` + `--broll-clip`) or Preview Offline (`--dry-run`)

Combine any local reaction clip and product B-roll clip with balanced stereo loudness and synced captions at `$0` API cost:

```sh
node scripts/create.mjs \
  --clip /path/to/reaction-5s.mp4 \
  --broll-clip /path/to/product-5s.mp4 \
  --out ./out
```

Or inspect the complete prompt pack, storyboard, `.srt` captions, and bundled sample media locally before spending a penny:

```sh
node scripts/create.mjs --dry-run --out ./out
```

## What You Get

- `character-sheet.png` — Crisp `3×2` 6-panel studio turnaround sheet on a flat neutral gray backdrop (Full-Body Front / 90° Side / Back + Head-and-Shoulders Close-Up Front / 90° Side / Back) locked for repeatable brand identity.
- `reaction-hook-5s.mp4` — Standalone 5-second vertical `720×1280` 24fps H.264 MP4 selfie reaction hook with 48kHz stereo AAC voice and natural bedroom acoustics (`< 5 MB`).
- `full-ad-10s.mp4` — Seamless 10-second stitched vertical master DTC ad (`720×1280` 24fps H.264 + normalized 48kHz stereo AAC, `< 5 MB`).
- `hover.mp4` — Optimized web preview MP4 (`<= 2.4 MB`) preserving full 48kHz stereo AAC audio for instant storefront playback.
- `cover.webp` & `poster.webp` — `1200×750` (16:10) widescreen storefront cover from the peak reaction frame (`<= 120 KB`) and `720×1280` vertical video poster (`<= 120 KB`).
- `captions.srt`, `storyboard.json`, `prompt-pack.json`, & `cost-receipt.json` — Safe-zone synced subtitles, full prompt specification, and a secret-free auditable cost breakdown.

## Boundaries

- **100% Free & Open (MIT)**: Zero licensing fees, zero subscription lock-in, and zero watermarks. You pay only your chosen image and video API provider directly when running live generation.
- **Keep Keys Strictly Local**: Never hardcode or commit API keys; supply credentials only through local environment variables (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or custom `IMAGE_API_KEY` + `IMAGE_API_BASE_URL` / `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).
- **Pre-Launch Brand Review**: Watch every generated clip with sound on and verify product label spelling and clear disclosure compliance before launching paid ad campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
