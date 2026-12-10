---
name: before-after-ugc-split-video
description: "Turn one product photo into a dramatic 10-second vertical before-and-after UGC transformation video with natural voice audio and synced captions."
license: MIT
---

# Before & After UGC Split Video

Turn a single product photo into a scroll-stopping 10-second vertical before-and-after transformation video for TikTok, Instagram Reels, and Meta Ads. This free, open-source MIT skill opens on an immediately relatable "before" struggle, switches cleanly into a dramatic real-time "after" reveal with natural stereo voiceover, holds your exact product sharply in the mobile safe zone, and finishes with an authentic creator recommendation.

## YOU SAY

- `"Create a 10-second Before & After UGC transformation video for our LUMEN Halo Pro desk key light using ./lumen-light.png."`
- `"Generate a before-and-after vertical ad clip for our skincare serum using ./product.png showing dull morning skin transforming into a bright hydrated glow."`
- `"Package my filmed phone clip ./before-after-raw.mp4 with synced mobile captions, a vertical preview MP4, poster image, and widescreen 16:10 storefront cover."`

## When to Use

- Cold-traffic TikTok Shop, Instagram Reels, and Meta Advantage+ video ads where a visual before-to-after contrast stops the scroll in under 3 seconds.
- Creator lighting, desk tech, home upgrades, beauty, and skincare products with a clear, immediate visual payoff.
- Fast creative testing at zero skill licensing cost: preview locally with the built-in sample clip, package your own filmed phone video (`--clip`), or generate live using your own video API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom `openai-compatible` endpoint via `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).

## How to Generate Your Video

### Option 1 · Generate Live with Your Own Video API Key

Drop in your real product photo and set your preferred video API key in your terminal (tier-1 defaults: `GEMINI_API_KEY` with `--provider gemini-veo`, `OPENAI_API_KEY` with `--provider openai-sora`, `FAL_KEY` with `--provider fal-kling`, or `HEYGEN_API_KEY`):

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --reference /path/to/your-product.png \
  --set brand="LUMEN" \
  --set productName="Halo Pro Bi-Color Creator Key Light" \
  --set hook="This is what my client calls and product videos looked like last week." \
  --set benefit="Then I switched on the LUMEN Halo Pro." \
  --set price="$129" \
  --out ./out
```

Supported video providers via `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`, default model `veo-2.0-generate-001`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`, default model `sora-2`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` — optional custom OpenAI-compatible `/v1/videos` endpoint (`--provider openai-compatible`).

### Option 2 · Post-Produce Your Own Filmed Clip (`--clip`)

Already filmed a vertical before-and-after transformation on your phone? Pass `--clip /path/to/raw.mp4` to package your clip with synced `.srt` captions, web-ready preview MP4, poster image, and 16:10 widescreen cover:

```sh
node scripts/create.mjs \
  --clip /path/to/your-clip.mp4 \
  --set brand="LUMEN" \
  --set productName="Halo Pro Bi-Color Creator Key Light" \
  --out ./out
```

### Option 3 · Preview Offline First (`--dry-run`)

Inspect the complete 4-beat director storyboard, product anchor prompt, `.srt` captions, and built-in sample preview locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --reference /path/to/your-product.png \
  --dry-run \
  --out ./out
```

## What You Get

- `hover.mp4` — Smooth 9:16 vertical `720×1280` 24fps MP4 with full 48kHz stereo AAC voice audio, optimized under 2.4 MB for instant storefront and mobile playback.
- `master.mp4` — High-quality 9:16 vertical master MP4 ready to upload to TikTok Ads Manager, Instagram Reels, or Shopify product pages.
- `cover.webp` — Cinematic `1200×750` (16:10) storefront cover extracted from the peak after-reveal highlight frame.
- `poster.webp` — Vertical `720×1280` opening video poster.
- `storyboard.json` & `prompt-pack.json` — Complete 4-beat before-to-after camera, lighting contrast, emotion arc, and product label-lock prompt specification.
- `captions.srt` — Time-coded subtitle track formatted for TikTok and Reels safe margins.

## Boundaries

- **100% Free & Open (MIT)**: No paid tier, no subscription lock-in, and no watermark. You only pay your chosen video provider directly if you run live AI video generation.
- **Keep Keys Local**: Never hardcode API keys in files; pass your video provider key only through local environment variables.
- **Pre-Launch Check**: Always watch your generated clip with sound on and verify product shape and brand lettering before launching paid ad campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
