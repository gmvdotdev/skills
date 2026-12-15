---
name: unboxing-first-impression-video
description: "Make a 10-second vertical unboxing reel from a product photo or phone clip. Open the parcel, share a first reaction, show a detail and invite shoppers to take a closer look."
license: MIT
---

# First Impression Unboxing Video

Give shoppers a sense of scale before they order. Start with the rustle of a parcel, lift the product into morning light, linger on one detail and show where it fits into a daily routine. The New Year Reset example features NORD Marine Collagen Peptides on a sunlit oak kitchen counter.

## Preview for $0

Run these commands from the skill folder after [setting up the local tools](references/hosts.md). Use a fresh output folder for each take.

```sh
node scripts/create.mjs --offline-sample --out ./sample
node scripts/create.mjs --dry-run --no-sample --reference ./serum.png \
  --set brand=SOLA --set 'productName=Glow Serum' --out ./plan
```

The first command packages the included example. The second writes just the shot plan, script and captions. Omit `--no-sample` to see the example alongside the plan. Changing the script leaves the example footage and its audio intact. Both preview modes stay on your computer even when a provider key is present.

## Use your own footage for $0

Record vertically with sound. Open the box in the first 2½ seconds, lift the product by second five, then show a texture or fastening. Leave the last 2½ seconds for a steady view and a short invitation. Keep the label near the middle and away from the buttons along the right and bottom edges.

```sh
node scripts/create.mjs --clip ./phone.mp4 --set brand=SOLA \
  --set 'productName=Glow Serum' --set 'hook=My parcel is here!' \
  --cover-time 4 --out ./filmed
```

This uses the original performance and sound. Match the plan duration to your recording with `--duration`. Check the separate captions against what was actually said. The script does not transcribe or dub your clip.

## Generate a new take with your own key

Choose a provider and set its key privately in your environment. A live request sends the script and, for image-based generation, the product photo to that provider. The skill is free under MIT. Your provider may charge for each generation.

- Google Gemini Veo uses `--provider gemini-veo` and `GEMINI_API_KEY`.
- OpenAI Sora uses `--provider openai-sora` and `OPENAI_API_KEY`.
- FAL Kling uses `--provider fal-kling` and `FAL_KEY`.
- HeyGen uses `--provider heygen`, `HEYGEN_API_KEY`, `--avatar-id` and `--voice-id`. This option delivers the spoken lines through an avatar and skips the photo.
- An OpenAI-compatible video service uses `--provider openai-compatible`, `VIDEO_API_KEY` and `VIDEO_API_BASE_URL` ending in `/v1`.

```sh
node scripts/create.mjs --provider gemini-veo --reference ./serum.png \
  --set brand=SOLA --set 'productName=Glow Serum' \
  --set 'packagingNote=Amber glass with a white dropper.' \
  --set 'hook=Look what just arrived!' --set 'benefit=I like this little grip.' \
  --set 'cta=See it up close.' --set 'emotionArc=Curious to delighted' \
  --duration 10 --aspect 9:16 --resolution 720p --out ./take-one
```

Add `--dry-run` to review before spending. Without a provider the command defaults to a dry run. Use `--model` to choose a model that accepts your requested length, framing and sound. Options vary by provider. Run `--help` for the full list of settings. An optional `--set 'price=$32'` puts the price in the third spoken line. Use only accurate details and avoid promises about health results.

## Check before sharing

- Play `master.mp4` and the smaller `hover.mp4` with sound. Verify the first frame, hand movements, packaging print and pronunciation. The default preview is vertical at 720 × 1280 and 24 frames per second.
- Review `qa-strip.png` for the opening, middle and finish. Check the vertical `poster.webp` and wide `cover.webp`. Use `--cover-time` in seconds to pick a different cover frame.
- Compare `captions.srt` with the recording before adding subtitles in your editor. Captions stay separate from the picture.
- Review `storyboard.json` and `prompt-pack.json` for the next take. Check `manifest.json` or `video-receipt.json` for the mode, footage source and measured preview details. A live run also saves `raw-clip.mp4` so you can edit it and use `--clip` without another charge.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
