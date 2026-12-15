---
name: kinetic-price-drop-motion
description: "Make a 10-second vertical flash-sale video with clear before-and-after prices, shipping perks, a deadline, and a promo code. Use your own footage for free or generate product footage with your video API key."
license: MIT
compatibility: "Requires Node.js 20+, local FFmpeg with H.264 and WebP support, and Chromium through Node or Python Playwright for the PNG cards."
---

# Flash-Sale & Price-Drop Motion Video

Turn your product footage into a vertical flash-sale video for TikTok and Reels. Four timed cards introduce the sale, reveal the new price, show why it is worth buying, and finish with the deadline and promo code. The skill is free under the MIT license, and editing your own clips costs $0 in API fees.

## Mode A · Generate footage with your own video API key

Start with a clear product photo, then enter your offer. The video service creates the footage and the skill adds your exact offer locally. The service bills your account for live generation.

```sh
node scripts/create.mjs --reference ./product.png --provider gemini-veo \
  --set brand=KOVA --set 'productName=Precision Espresso Machine' \
  --set 'originalPrice=$349' --set 'salePrice=$249' --out ./out/live
```

Export the key for your chosen service in your shell. Use `--model` to select a model that supports the footage you need.

- Google Gemini Veo uses `GEMINI_API_KEY` and `--provider gemini-veo`.
- OpenAI Sora uses `OPENAI_API_KEY` and `--provider openai-sora`.
- FAL Kling uses `FAL_KEY` and `--provider fal-kling`.
- HeyGen uses `HEYGEN_API_KEY` and `--provider heygen` with `--avatar-id` and `--voice-id` from your account. This route generates an avatar-led reading. Use a product-video model for photo-based studio footage.
- An OpenAI-compatible video endpoint uses `VIDEO_API_KEY`, `VIDEO_API_BASE_URL`, and `--provider openai-compatible`.

Models vary in shot length, image fidelity, and audio support. The live run keeps `raw-clip.mp4` so you can check the footage and reuse it for future offers.

## Mode B · Remix locally for $0

Use a clean, centered clip with room above the product for the cards. The skill crops to 9:16, keeps the clip's length and existing sound, and scales the four card timings to fit. Use a 10-second clip to match the demo pacing.

```sh
node scripts/create.mjs --clip ./raw.mp4 --out ./out/sola \
  --set brand=SOLA --set 'productName=Daily Face Serum' \
  --set 'headline=YOUR DAILY GLOW. NOW ON SALE.' \
  --set 'originalPrice=$89' --set 'salePrice=$59' \
  --set 'specHighlight=30 ML DAILY SERUM' \
  --set 'shippingPerks=FREE 2-DAY SHIPPING' \
  --set 'countdownText=ENDS SUNDAY AT MIDNIGHT' --set promoCode=GLOW30
```

Repeat the command with a different output folder for each SKU or price. The savings badge recalculates when you change the two prices. Use `--set savingsBadge=...` to supply your own claim. Single-quote prices that contain dollar signs.

Run `--offline-sample` to watch the bundled KOVA demo and generate your own four PNGs and captions. The demo keeps its original offer on screen and the new PNGs stay separate. Passing the bundled file to `--clip` applies the same protection. `--force-overlays` intentionally layers new cards over the demo. Use a clean clip to replace the wording in a finished video.

Run `--dry-run` to generate the prompts, cards, and captions without calling a video service. The preview includes the demo when it is available. Add `--no-sample` for a cards-only run. An explicit `--clip` also stays offline even when video credentials are available. Use `--no-overlays` to skip new card rendering or `--cover-time 3.4` to select the cover frame.

## The four cards

- **0.35–2.55 s** · Limited flash drop and sale headline.
- **2.75–5.25 s** · Previous price, new price, and amount saved.
- **5.45–7.55 s** · Product feature, shipping, and warranty.
- **7.75–9.90 s** · Offer deadline, prices, promo code, and call to action.

Set `brand`, `productName`, `eyebrow`, `headline`, `originalPrice`, `salePrice`, `savingsBadge`, `specHighlight`, `shippingPerks`, `countdownText`, `promoCode`, `accent`, `hook`, `benefit`, or `cta` with repeatable `--set key=value` options. The countdown is the wording you enter. Set it to match the actual offer deadline. `hook` and `benefit` are storyboard notes.

## Files you get

- `master.mp4` and `hover.mp4` · 720 × 1280 H.264 video at 24 frames per second. The preview is under 2.5 MB, with 48 kHz stereo AAC when the source has sound.
- `cover.webp` and `poster.webp` · A 1200 × 750 landscape cover and a 720 × 1280 vertical poster, each under 120 KB.
- `overlays/beat-1.png` through `beat-4.png` · Four transparent cards inside the TikTok safe area.
- `qa-strip.png`, `captions.srt`, `storyboard.json`, `prompt.txt`, `prompt-pack.json`, `manifest.json`, and `video-receipt.json` · Frame review, offer captions, shot directions, and render details.

Watch the clip on a phone before publishing and check the offer against the prices, code, shipping terms, and deadline shoppers see at checkout.

[Supported agents](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
