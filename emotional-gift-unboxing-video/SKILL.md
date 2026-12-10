---
name: emotional-gift-unboxing-video
description: "Turn one product photo into a heartwarming 10-second gift-unboxing story video with authentic candlelight audio and genuine reaction emotion."
license: MIT
---

# Emotional Gift Unboxing Video

Turn a single product photo into a cinema-grade 10-second vertical gift-unboxing story for Holiday, Valentine's Day, Mother's Day, and year-round gifting campaigns. Warm golden candlelight, slow satin ribbon untying, and an unscripted moved-to-tears reaction showcase your real bottle or gift box with crystal-clear label legibility and natural stereo sound.

## When to Use

- Q4 Holiday, Valentine's Day, Mother's Day, Father's Day, and birthday gift campaigns where heartfelt emotion drives shares, saves, and high-AOV bundle orders.
- Fragrances, jewelry, luxury skincare, candles, coffee gear, and keepsake gifts that need authentic human unboxing stories without casting actors or booking a film crew.
- Instant offline preview with the built-in sample clip, or live generation using your own video API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom `openai-compatible` endpoint via `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).

## How to Generate Your Video

### Option 1 · Generate Live with Your Own Video API Key

Drop in your real product photo and set your preferred video API key in your terminal (tier-1 defaults: `GEMINI_API_KEY` with `--provider gemini-veo`, `OPENAI_API_KEY` with `--provider openai-sora`, `FAL_KEY` with `--provider fal-kling`, or `HEYGEN_API_KEY`):

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --reference /path/to/your-product.png \
  --set brand="KAIRO" \
  --set productName="Eau de Parfum" \
  --set hook="I did not expect a holiday gift to actually make me cry." \
  --set benefit="The moment she lifted KAIRO out of the tissue paper, she lost it." \
  --set price="$118" \
  --out ./out
```

Supported providers via `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`, default model `veo-2.0-generate-001`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`, default model `sora-2`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` — optional custom OpenAI-compatible `/v1/videos` endpoint (`--provider openai-compatible`).

### Option 2 · Post-Produce Your Own Filmed Clip (`--clip`)

Already filmed a real gifting moment? Pass `--clip /path/to/raw.mp4` to package your clip with synced `.srt` captions, web-ready preview MP4, poster image, and 16:10 widescreen cover:

```sh
node scripts/create.mjs \
  --clip /path/to/your-clip.mp4 \
  --set brand="KAIRO" \
  --set productName="Eau de Parfum" \
  --out ./out
```

### Option 3 · Preview Offline First (`--dry-run`)

Preview the full 4-beat gifting storyboard, product label-lock prompt, `.srt` captions, and built-in sample video locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --reference /path/to/your-product.png \
  --dry-run \
  --out ./out
```

## What You Get

- `hover.mp4` — Smooth 9:16 vertical `720×1280` 24fps MP4 with full 48kHz stereo AAC audio, optimized under 2.4 MB for instant storefront and mobile playback.
- `master.mp4` — High-quality 9:16 vertical master MP4 ready to upload to TikTok Ads Manager, Instagram Reels, or Shopify product pages.
- `cover.webp` — Cinematic `1200×750` (16:10) storefront cover extracted from the peak emotional reveal frame.
- `poster.webp` — Vertical `720×1280` opening video poster.
- `storyboard.json` & `prompt-pack.json` — Complete 4-beat candlelit camera, warm lighting, emotion arc, and product label-lock prompt specification.
- `captions.srt` — Time-coded subtitle track formatted for TikTok and Reels safe margins.

## Boundaries

- Never hardcode API keys in files; pass your video provider key only through local environment variables.
- Always watch your generated video with sound on and double-check front-label lettering before launching paid campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
