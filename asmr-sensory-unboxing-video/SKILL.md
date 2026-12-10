---
name: asmr-sensory-unboxing-video
description: "Turn one product photo into a crisp 10-second ASMR unboxing and macro texture reveal video with tactile stereo foley sound and sharp label detail."
license: MIT
---

# ASMR Sensory Unboxing Video

Turn a single product photo into a hypnotic 10-second vertical ASMR unboxing and macro texture video designed for sound-on TikTok, Instagram Reels, and luxury product pages. Sunlit honed travertine stone, deliberate lid twists, crisp tactile foley audio, and a glossy fingertip cream scoop showcase your real jar or bottle with spotless front-label typography.

## When to Use

- Skincare creams, serums, body butters, cleansers, candles, drinks, and luxury tabletop products that sell on tactile feel and formula richness.
- Sound-on TikTok, Instagram Reels, and Shopify product gallery loops inspired by Rhode, Glossier, and Aesop editorial macro videos.
- Instant offline preview with the built-in sample clip, or live generation using your own video API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom `openai-compatible` endpoint via `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).

## How to Generate Your Video

### Option 1 · Generate Live with Your Own Video API Key

Drop in your real product photo and set your preferred video API key in your terminal (tier-1 defaults: `GEMINI_API_KEY` with `--provider gemini-veo`, `OPENAI_API_KEY` with `--provider openai-sora`, `FAL_KEY` with `--provider fal-kling`, or `HEYGEN_API_KEY`):

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --reference /path/to/your-product.png \
  --set brand="ORRA" \
  --set productName="Barrier Repair Cream" \
  --set hook="Listen to the quiet ritual of opening ORRA." \
  --set benefit="Whipped ceramide cushion that melts on contact." \
  --set price="$48" \
  --out ./out
```

Supported providers via `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`, default model `veo-2.0-generate-001`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`, default model `sora-2`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` — optional custom OpenAI-compatible `/v1/videos` endpoint (`--provider openai-compatible`).

### Option 2 · Post-Produce Your Own Filmed Clip (`--clip`)

Already filmed a tabletop ASMR clip? Pass `--clip /path/to/raw.mp4` to package your video with subtle `.srt` captions, web-ready preview MP4, poster image, and 16:10 widescreen cover:

```sh
node scripts/create.mjs \
  --clip /path/to/your-clip.mp4 \
  --set brand="ORRA" \
  --set productName="Barrier Repair Cream" \
  --out ./out
```

### Option 3 · Preview Offline First (`--dry-run`)

Preview the full 4-beat ASMR macro storyboard, product label-lock prompt, `.srt` captions, and built-in sample video locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --reference /path/to/your-product.png \
  --dry-run \
  --out ./out
```

## What You Get

- `hover.mp4` — Smooth 9:16 vertical `720×1280` 24fps MP4 with crisp 48kHz stereo ASMR foley audio, optimized under 2.4 MB for instant storefront and mobile playback.
- `master.mp4` — High-quality 9:16 vertical master MP4 ready to upload to TikTok Ads Manager, Instagram Reels, or Shopify product pages.
- `cover.webp` — Cinematic `1200×750` (16:10) storefront cover extracted from the glossy macro cream-scoop peak frame.
- `poster.webp` — Vertical `720×1280` opening video poster.
- `storyboard.json` & `prompt-pack.json` — Complete 4-beat macro tabletop camera, sunlit travertine lighting, tactile sound arc, and product label-lock prompt specification.
- `captions.srt` — Minimal subtitle track formatted for TikTok and Reels safe margins.

## Boundaries

- Never hardcode API keys in files; pass your video provider key only through local environment variables.
- Always watch your generated video with sound on and double-check front-label lettering before publishing to storefronts or ad accounts.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
