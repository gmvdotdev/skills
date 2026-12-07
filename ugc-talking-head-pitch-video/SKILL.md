---
name: ugc-talking-head-pitch-video
description: "Turn one product photo and three selling points into a realistic 10-second vertical talking-head pitch video with natural voice audio and synced captions."
license: MIT
---

# UGC Talking-Head Pitch Video

Turn a single product photo into a natural, direct-to-camera 10-second vertical pitch video for TikTok, Instagram Reels, and Meta Ads. A relatable creator holds your real product in sunlit living-room daylight, speaks directly into the lens with native stereo audio, and keeps your packaging shape and front label razor sharp from hook to closing smile.

## When to Use

- Cold-traffic TikTok Shop, Instagram Reels, and Meta Advantage+ video ads where a human eye-contact hook beats static banners.
- Skincare, supplements, drinks, beauty, and everyday DTC products that need rapid creator-style hook variations without paying $200–$400 per creator shoot.
- Instant offline preview with the built-in sample clip, or live generation using your own video API key (`LAOZHANG_API_KEY`, `GEMINI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or `OPENAI_API_KEY`).

## How to Generate Your Video

### Option 1 · Generate Live with Your Own Video API Key

Drop in your real product photo and set your preferred video API key in your terminal (recommended: `LAOZHANG_API_KEY` with `gemini-omni-1.2-flash` or `dreamina-seedance-2-5-260628`, or `GEMINI_API_KEY` / `FAL_KEY`):

```sh
LAOZHANG_API_KEY="<your-key>" node scripts/create.mjs \
  --reference /path/to/your-product.png \
  --set brand="SOLA" \
  --set productName="15% Vitamin C Serum" \
  --set hook="Okay, I finally get why everyone keeps restocking this serum." \
  --set benefit="One dropper every morning and my skin looks noticeably brighter." \
  --set price="$34" \
  --out ./out
```

Supported providers via `scripts/lib/byok-video.mjs`:
- `LAOZHANG_API_KEY` (or `VIDEO_API_KEY`) — default model `gemini-omni-1.2-flash` (also supports `dreamina-seedance-2-5-260628` via `--model`).
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`).

### Option 2 · Post-Produce Your Own Filmed Clip (`--clip`)

Already filmed a vertical clip on your phone? Pass `--clip /path/to/raw.mp4` to package your video with synced `.srt` captions, web-ready preview MP4, poster image, and 16:10 widescreen cover:

```sh
node scripts/create.mjs \
  --clip /path/to/your-clip.mp4 \
  --set brand="SOLA" \
  --set productName="15% Vitamin C Serum" \
  --out ./out
```

### Option 3 · Preview Offline First (`--dry-run`)

Preview the full 4-beat director storyboard, anti-hallucination product prompt, `.srt` captions, and built-in sample video locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --reference /path/to/your-product.png \
  --dry-run \
  --out ./out
```

## What You Get

- `hover.mp4` — Smooth 9:16 vertical `720×1280` 24fps MP4 with full 48kHz stereo AAC audio, optimized under 2.4 MB for instant storefront and mobile playback.
- `master.mp4` — High-quality 9:16 vertical master MP4 ready to upload to TikTok Ads Manager, Instagram Reels, or Shopify product galleries.
- `cover.webp` — Cinematic `1200×750` (16:10) storefront cover extracted from the peak highlight frame.
- `poster.webp` — Vertical `720×1280` first-frame video poster.
- `storyboard.json` & `prompt-pack.json` — Complete 4-beat talking-head camera, lighting, emotion arc, and product label-lock prompt specification.
- `captions.srt` — Time-coded subtitle track formatted for TikTok and Reels safe margins.

## Boundaries

- Never hardcode API keys in files; pass your video provider key only through local environment variables.
- Always watch your generated video with sound on and double-check front-label lettering before launching paid campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
