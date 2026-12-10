---
name: founder-story-hook-video
description: "Turn one product photo and your origin story into an authentic 10-second vertical founder-hook video with natural voice audio and synced captions."
license: MIT
---

# Founder Story Hook Video

Turn a single product photo into a high-trust 10-second vertical founder origin-story video for TikTok, Instagram Reels, and Meta Ads. This free, open-source MIT skill places an authentic DTC founder in a sunlit design workshop holding your exact product clearly in frame, sharing why they built it with natural stereo voiceover, showcasing the hero craftsmanship in the mobile safe zone, and closing with a warm friend-to-friend toast.

## YOU SAY

- `"Create a 10-second Founder Story Hook video for our KINETIC Aero-24 thermal bottle using ./kinetic-bottle.png."`
- `"Generate a founder origin-story vertical ad for our pour-over kettle using ./product.png explaining why we tested 14 spouts to stop morning drips."`
- `"Package my filmed founder video ./founder-take.mp4 with synced mobile captions, a vertical preview MP4, poster image, and widescreen 16:10 storefront cover."`

## When to Use

- Evergreen cold-traffic prospecting on TikTok Ads, Instagram Reels, and Meta Advantage+ where founder conviction and product craft outperform discount banners.
- Drinkware, home goods, outdoor gear, food and beverage, and skincare brands with a clear "why we built this" prototype breakthrough story.
- Rapid creative testing at zero skill licensing cost: preview locally with the built-in sample clip, package your own filmed phone clip (`--clip`), or generate live with your own video API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom `openai-compatible` endpoint via `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).

## How to Generate Your Video

### Option 1 · Generate Live with Your Own Video API Key

Drop in your real product photo and set your preferred video API key in your terminal (tier-1 defaults: `GEMINI_API_KEY` with `--provider gemini-veo`, `OPENAI_API_KEY` with `--provider openai-sora`, `FAL_KEY` with `--provider fal-kling`, or `HEYGEN_API_KEY`):

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --reference /path/to/your-product.png \
  --set brand="KINETIC" \
  --set productName="Aero-24 Vacuum Insulated Thermal Bottle" \
  --set hook="We went through nineteen prototypes because every steel bottle ruined my morning coffee." \
  --set benefit="That metallic aftertaste drove me crazy, so we lined ours with pure ceramic." \
  --set price="$44" \
  --out ./out
```

Supported video providers via `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`, default model `veo-2.0-generate-001`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`, default model `sora-2`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen avatar video (`--provider heygen`).
- `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` — optional custom OpenAI-compatible `/v1/videos` endpoint (`--provider openai-compatible`).

### Option 2 · Post-Produce Your Own Filmed Clip (`--clip`)

Already recorded a quick founder clip in your studio? Pass `--clip /path/to/raw.mp4` to package your clip with synced `.srt` captions, web-ready preview MP4, poster image, and 16:10 widescreen cover:

```sh
node scripts/create.mjs \
  --clip /path/to/your-clip.mp4 \
  --set brand="KINETIC" \
  --set productName="Aero-24 Vacuum Insulated Thermal Bottle" \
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
- `master.mp4` — High-quality 9:16 vertical master MP4 ready to upload to TikTok Ads Manager, Instagram Reels, or Shopify product galleries.
- `cover.webp` — Cinematic `1200×750` (16:10) storefront cover extracted from the peak product-hero highlight frame.
- `poster.webp` — Vertical `720×1280` opening video poster.
- `storyboard.json` & `prompt-pack.json` — Complete 4-beat workshop camera, natural window lighting, founder emotion arc, and product label-lock prompt specification.
- `captions.srt` — Time-coded subtitle track formatted for TikTok and Reels safe margins.

## Boundaries

- **100% Free & Open (MIT)**: No paid tier, no subscription lock-in, and no watermark. You only pay your chosen video provider directly if you run live AI video generation.
- **Keep Keys Local**: Never hardcode API keys in files; pass your video provider key only through local environment variables.
- **Pre-Launch Check**: Always watch your generated video with sound on and double-check front wordmark lettering before launching paid ad campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
