---
name: kinetic-product-launch-motion
description: "Pair 10-second stereo studio product cinema with 4 beat-synced kinetic typography callouts and a zero-typo launch price card for TikTok and Reels."
license: MIT
---

# Kinetic Product Launch Motion Video

Turn one product photo—or your own raw studio clip—into a flagship 10-second vertical product launch video combining genuine 48 kHz stereo macro cinema footage with 4 razor-sharp, beat-synced kinetic typography callouts and a zero-typo launch price card. Built for TikTok Ads, Instagram Reels, and Shopify product drops, this free open-source MIT skill locks every spec figure, strikethrough compare-at price, and offer pill strictly inside the TikTok 9:16 mobile safe zone so nothing ever clips, garbles, or gets buried behind social UI buttons.

## YOU SAY

- `"Create a 10-second kinetic product launch motion video for our AURA Studio ANC Headphones using ./aura-headphones.png at $189 (compare at $249)."`
- `"Composite custom beat-synced kinetic callouts onto our raw studio clip ./raw-spin.mp4 for KOVA Apex Watch with -50m waterproof, 14-day battery, and $219 launch pricing."`
- `"Preview the 4 transparent kinetic typography overlays and synced captions offline at $0 before running live video generation."`

## When to Use

- Flagship product drops, hardware launches, and limited-edition offers on TikTok Ads, Instagram Reels, YouTube Shorts, and Meta Advantage+ where exact specs (`-48 dB`, `40 HRS`) and accurate launch pricing (`$189` vs `$249`) drive conversions.
- Consumer tech gadgets, home and studio hardware, outdoor gear, and luxury skincare brands that need zero-typo numeric callouts over genuine dark-studio cinema footage.
- Dual-mode flexibility at `$0` skill licensing cost: generate base stereo cinema live with your own video API key (Mode A) or burn customizable kinetic overlays onto your own filmed clip (`--clip`) at `$0` API cost (Mode B).

## 4 Beat-Synced Kinetic Typography Overlays (TikTok Safe Zone)

Every overlay is rendered as a crisp transparent `720×1280` RGBA graphic strictly inside the TikTok 9:16 safe zone (`left >= 52px`, `right >= 124px`, `top >= 115px`, `bottom >= 270px`) with alternating top/bottom rhythm so your centered product stays 100% unobstructed:

1. **Beat 1 (`0.35s – 2.55s`)** — Top luxury drop pill (`NEW LAUNCH · AURA`) + bold Swiss display headline (`SILENCE, REENGINEERED`).
2. **Beat 2 (`2.75s – 5.15s`)** — Lower-safe giant kinetic stat callout (`-48 dB` + `HYBRID ADAPTIVE ANC`).
3. **Beat 3 (`5.35s – 7.55s`)** — Upper-safe craft & endurance spec (`40 HRS` + `STUDIO LOSSLESS BATTERY`).
4. **Beat 4 (`7.75s – 9.90s`)** — Lower-safe zero-typo launch price card (`$189`, strikethrough `$249`, dynamic savings tag, and `LAUNCH EDITION · FREE SHIPPING` pill).

## How to Generate Your Video

### Mode A · Live Video Generation + Kinetic Overlays (BYOK)

Pass your product photo and set your preferred tier-1 video provider key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or an optional custom OpenAI-compatible endpoint via `VIDEO_API_KEY` + `VIDEO_API_BASE_URL`). The skill generates genuine 10-second 48 kHz stereo studio macro footage with zero burned-in AI text, then composites all 4 crisp kinetic typography beats cleanly on top:

```sh
GEMINI_API_KEY="<your-key>" node scripts/create.mjs \
  --provider gemini-veo \
  --reference /path/to/your-product.png \
  --set brand="AURA" \
  --set productName="Studio ANC Headphones" \
  --set eyebrow="NEW LAUNCH · AURA" \
  --set headline="SILENCE, REENGINEERED" \
  --set stat1Value="-48 dB" \
  --set stat1Label="HYBRID ADAPTIVE ANC" \
  --set stat2Value="40 HRS" \
  --set stat2Label="STUDIO LOSSLESS BATTERY" \
  --set price="$189" \
  --set compareAtPrice="$249" \
  --set offerPill="LAUNCH EDITION · FREE SHIPPING" \
  --set accent="#E6C27A" \
  --out ./out
```

Supported video providers via `scripts/lib/byok-video.mjs`:
- `GEMINI_API_KEY` — Google Gemini Veo (`--provider gemini-veo`, default model `veo-2.0-generate-001`).
- `OPENAI_API_KEY` — OpenAI Sora (`--provider openai-sora`, default model `sora-2`).
- `FAL_KEY` — FAL Kling image-to-video (`--provider fal-kling`).
- `HEYGEN_API_KEY` — HeyGen video (`--provider heygen`).
- `VIDEO_API_KEY` + `VIDEO_API_BASE_URL` — optional custom OpenAI-compatible `/v1/videos` endpoint (`--provider openai-compatible`).

### Mode B · `$0` Offline Overlay Compositing (`--clip`) & Offline Preview (`--offline-sample` / `--dry-run`)

Already have raw studio or smartphone product footage? Composite all 4 customizable beat-synced kinetic overlays directly onto your clip at `$0` API cost:

```sh
node scripts/create.mjs \
  --clip /path/to/your-raw-product-clip.mp4 \
  --set brand="KOVA" \
  --set productName="Apex Studio Speaker" \
  --set headline="PURE ACOUSTIC CLARITY" \
  --set stat1Value="102 dB" \
  --set stat1Label="ROOM-FILLING OUTPUT" \
  --set stat2Value="24 HRS" \
  --set stat2Label="WIRELESS PLAYBACK" \
  --set price="$219" \
  --set compareAtPrice="$299" \
  --set offerPill="DROP 01 · FREE EXPRESS SHIPPING" \
  --out ./out
```

Or preview your customized 4 transparent kinetic overlays (`out/overlays/beat-1..4.png`), cinema prompt (`prompt.txt`), synced `.srt` captions, and bundled sample video locally at `$0` API cost (smart anti-double-overlay protection automatically avoids stacking duplicate graphics onto the already-composited sample preview unless `--force-overlays` is explicitly passed):

```sh
node scripts/create.mjs --offline-sample --out ./out
# or inspect dry-run metadata without API calls:
node scripts/create.mjs --dry-run --out ./out
```

Pass `--no-overlays` to export clean base studio cinema without composited graphics, or `--cover-time <sec>` to pick the exact highlight frame for `cover.webp`.

## What You Get

- `hover.mp4` — Smooth 9:16 vertical `720×1280` 24fps H.264 MP4 with full 48 kHz stereo AAC audio and beat-synced kinetic typography, optimized under 2.4 MB for instant storefront playback.
- `master.mp4` — High-quality 9:16 vertical master MP4 ready for TikTok Ads Manager, Instagram Reels, and Shopify launch pages.
- `overlays/beat-1.png` .. `overlays/beat-4.png` — Four transparent `720×1280` RGBA kinetic typography graphics verified for zero clipping and strict TikTok safe-zone compliance.
- `cover.webp` & `poster.webp` — Cinematic `1200×750` (16:10) storefront cover and `720×1280` vertical video poster (each `<= 120 KB`).
- `qa-strip.png` — 3-frame contact sheet sampling opening, mid-reel, and launch-offer frames for instant visual review.
- `storyboard.json`, `captions.srt`, `prompt.txt`, `prompt-pack.json`, `manifest.json`, & `video-receipt.json` — Complete 4-beat director plan, synced subtitles, master cinema prompt, and auditable run metadata.

## Boundaries

- **100% Free & Open (MIT)**: Zero licensing fees, zero subscriptions, and zero watermarks. You pay only your chosen video API provider when running Mode A live generation; Mode B `--clip` compositing and `--offline-sample` preview cost `$0`.
- **Keep Keys Local**: Never hardcode or commit API keys in files; supply credentials strictly via local environment variables.
- **Pre-Launch Check**: Always review `qa-strip.png`, `overlays/beat-1..4.png`, and `hover.mp4` with sound on to verify product appearance, spec figures, and exact pricing before launching paid campaigns.

[Supported AI Agents](references/hosts.md) · [Third-Party Notices](references/third-party-notices.md)
