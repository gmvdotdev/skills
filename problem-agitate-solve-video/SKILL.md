---
name: problem-agitate-solve-video
description: "Create a 10-second Problem → Agitate → Solve ad for Meta Reels, TikTok and YouTube Shorts from a product photo or a local video. Includes timed captions, a product reveal and a clear offer."
license: MIT
---

# Problem → Agitate → Solve Video Ad

Open on a problem your shopper can see. Show why their usual fix falls short, introduce your product halfway through, then give them one reason to act. This free MIT skill makes a vertical ad for Meta Reels, TikTok and YouTube Shorts.

## YOU SAY

- “Plan a ten-second spot for my candle. The problem is checking work email at dinner.”
- “Use my phone footage and add captions. Keep the offer clear of the controls.”
- “Make a video from this product photo with my chosen provider and the approved copy.”

## Plan the four beats

Get the product name, one specific frustration, a failed workaround, the action that changes it and an offer. Use one short spoken line per beat. Include a proof point only when the merchant can substantiate it.

| Time | Direction | MORA example |
| --- | --- | --- |
| 0–2.4 s | Show the problem mid-action | A tired designer rubs her eyes at a cluttered desk. |
| 2.4–5 s | Show the cost of the usual fix | The soda tastes too sweet. She puts it aside and taps her fingers. |
| 5–7.8 s | Reveal the solution | Sunlight catches the condensation on MORA Botanical Yuzu & White Tea Sparkling Tonic in ice. |
| 7.8–10 s | Hold the label, proof and offer | The designer settles back to work. 15 cal · 2g organic sugar · 40mg L-Theanine · Try the 12-pack. |

## Preview locally

Run from this folder. See [local requirements](references/hosts.md). The demo includes voice, foley and visible captions. Both commands stay offline even with credentials present.

```sh
node scripts/create.mjs --dry-run --out ./demo

node scripts/create.mjs --dry-run --reference ./candle.png \
  --set brand=EMBER productName="Cedar Candle" \
  problem="Still working after dinner?" \
  agitate="One more email turns into ten." \
  solve="I close the laptop and light EMBER." \
  proof="Cotton wick" cta="Shop the cedar collection" --out ./plan
```

A new photo or any copy change starts a fresh plan with neutral directions. The preview never substitutes demo footage for a different product. Repeat `--set` per field if preferred. Use `--no-sample` for just the script and captions or `--offline-sample` for the original demo. Choose a separate output folder for each version.

## Package footage you already have

```sh
node scripts/create.mjs --clip ./candle.mp4 --out ./edit \
  --set brand=EMBER productName="Cedar Candle" \
  problem="Still working after dinner?" agitate="One more email turns into ten." \
  solve="I close the laptop and light EMBER." \
  proof="Cotton wick" cta="Shop the cedar collection" --burn-captions
```

Use a local MP4 with sound. This path keeps the footage and its audio, crops to fill the portrait frame and scales the cue times to the video length. Match the lines to the actual speech. Without `--burn-captions`, you get separate subtitles and the proof stays in the storyboard. With it, the edit includes visible subtitles and the optional proof above the offer.

## Generate with your own provider

Only start a paid job when the user requests it. Choose one provider and set its credentials locally. A photo and script go to that provider. The provider may charge you and may have limits on length, reference images or sound.

```sh
node scripts/create.mjs --provider gemini-veo --reference ./candle.png \
  --set brand=EMBER productName="Cedar Candle" \
  problem="Still working after dinner?" agitate="One more email turns into ten." \
  solve="I close the laptop and light EMBER." \
  proof="Cotton wick" cta="Shop the cedar collection" --out ./live
```

| Provider | Flag | Local environment |
| --- | --- | --- |
| Google Gemini | `--provider gemini-veo` | `GEMINI_API_KEY` |
| OpenAI | `--provider openai-sora` | `OPENAI_API_KEY` |
| FAL | `--provider fal-kling` | `FAL_KEY` |
| HeyGen | `--provider heygen --avatar-id ID --voice-id ID` | `HEYGEN_API_KEY` |
| Your own compatible endpoint | `--provider openai-compatible --model MODEL` | `VIDEO_API_KEY` and `VIDEO_API_BASE_URL` |

HeyGen reads the lines with an avatar and does not use the product photo. Use `--duration` to request a different length or `--cover-time` to choose a frame in seconds. Leave credentials and private endpoints out of commands, prompts and files. After a provider error, check job status before resubmitting.

## Review the output

- Every run writes `storyboard.json`, `prompt-pack.json`, `captions.srt`, `manifest.json` and `video-receipt.json`. Check the mode and source before sharing.
- Video runs add a 720×1280 master, `hover.mp4` at 24 fps, `poster.webp`, a 1200×750 `cover.webp` and `qa-strip.png`. Live generation also keeps `raw-clip.mp4`.
- Check the first frame for a stray product cutout. Watch with sound for timing, read the label at full size and verify every claim. Check again on mute. Keep captions away from faces and controls. Avoid adding a second subtitle layer to a captioned export.
- To compare hooks, change just the opening problem. Keep the reveal and offer identical, then compare early retention and clicks.

[Host setup](references/hosts.md) · [Third-party notices](references/third-party-notices.md)
