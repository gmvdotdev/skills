---
name: fake-podcast-hook-video
description: "Turn one product photo into a candid 10-second two-host podcast video clip with studio mics, natural banter audio, and sharp product reveal."
license: MIT
---

# Fake Podcast Hook Video

Turn a single product photo into a scroll-stopping 10-second vertical podcast clip that looks and sounds like a viral interview highlight. Two charismatic hosts wearing studio headphones lean into broadcast microphones in a warm acoustic-panel studio, laughing and debating why your product beats hyped rivals while holding your exact product clearly in frame.

## When to Use

- Cold-traffic TikTok Ads, Instagram Reels, and YouTube Shorts where unscripted podcast banter breaks through banner blindness immediately.
- Coffee gear, supplements, gadgets, home essentials, drinks, and clever DTC upgrades that shine in a conversational "insider recommendation" story.
- Instant offline preview with the built-in sample clip, or live generation using your own video API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom `openai-compatible` endpoint via `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).

## How to Generate Your Video

### Option 1 · Generate Live with Your Own Video API Key

Drop in your real product photo and set your preferred video API key in your terminal (tier-1 defaults: `GEMINI_API_KEY` with `--provider gemini-veo`, `OPENAI_API_KEY` with `--provider openai-sora`, `FAL_KEY` with `--provider fal-kling`, or `HEYGEN_API_KEY`):

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --reference /path/to/your-product.png \
  --set brand="KOVA" \
  --set productName="Precision Hand Coffee Grinder" \
  --set hook="Wait—you replaced your $400 electric grinder with that?" \
  --set benefit="Thirty seconds by hand and the grind is cleaner than every cafe near us." \
  --set price="$89" \
  --out ./out
```

Supported providers via `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`, default model `veo-2.0-generate-001`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`, default model `sora-2`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` — optional custom OpenAI-compatible `/v1/videos` endpoint (`--provider openai-compatible`).

### Option 2 · Post-Produce Your Own Filmed Clip (`--clip`)

Already filmed a studio mic clip? Pass `--clip /path/to/raw.mp4` to package your clip with synced `.srt` captions, web-ready preview MP4, poster image, and 16:10 widescreen cover:

```sh
node scripts/create.mjs \
  --clip /path/to/your-clip.mp4 \
  --set brand="KOVA" \
  --set productName="Precision Hand Coffee Grinder" \
  --out ./out
```

### Option 3 · Preview Offline First (`--dry-run`)

Preview the full 4-beat two-host podcast storyboard, product label-lock prompt, `.srt` captions, and built-in sample video locally at `$0` API cost:

```sh
node scripts/create.mjs \
  --reference /path/to/your-product.png \
  --dry-run \
  --out ./out
```

## What You Get

- `hover.mp4` — Smooth 9:16 vertical `720×1280` 24fps MP4 with full 48kHz stereo broadcast-style dialogue audio, optimized under 2.4 MB for instant storefront and mobile playback.
- `master.mp4` — High-quality 9:16 vertical master MP4 ready to upload to TikTok Ads Manager, Instagram Reels, or Meta Advantage+.
- `cover.webp` — Cinematic `1200×750` (16:10) storefront cover extracted from the peak two-host reaction frame.
- `poster.webp` — Vertical `720×1280` opening video poster.
- `storyboard.json` & `prompt-pack.json` — Complete 4-beat podcast studio camera, moody warm lighting, two-host banter arc, and product label-lock prompt specification.
- `captions.srt` — Time-coded subtitle track formatted for TikTok and Reels safe margins.

## Boundaries

- Never hardcode API keys in files; pass your video provider key only through local environment variables.
- Always watch your generated video with sound on and double-check front-label lettering before launching paid campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
