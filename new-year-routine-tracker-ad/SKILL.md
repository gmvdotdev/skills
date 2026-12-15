---
name: new-year-routine-tracker-ad
description: "Make a 30-day routine ad from one product photo and three milestones. Use it for a New Year wellness campaign, a skincare routine or a daily drink. Get square, portrait and vertical ads plus a cover, all offline."
license: MIT
---

# New Year 30-Day Routine Tracker Ad

Show shoppers how to start on Day 1, check in on Day 14 and finish the month on Day 30. Each ad pairs your photo with three connected cards, a row of 28 checked days and two open circles, and your offer. The four images cost $0 to make and stay on your computer.

## What to bring

Use one sharp, front-facing product photo. A transparent PNG with a little space around the edges works best. The ad fits the whole photo into the space available, keeping its proportions and original label. It never redraws the type or crops the packaging.

For the January 10 New Year Reset, start preparing on December 20. Pick one short action for each milestone. The checked days illustrate a sample routine. They do not track a customer’s activity.

## Make your first ad

From this skill’s folder, run the following command with the path to your photo. This example shows a morning coffee routine.

```sh
node scripts/create.mjs --product ./coffee.png --out ./out/coffee \
  --theme botanical-linen --accent "#315C47" \
  --set brand="GROVE" --set productName="Morning Blend" \
  --set eyebrow="30-DAY ROUTINE · NEW YEAR RESET" \
  --set headline="MAKE TIME FOR MORNINGS" \
  --set day1Detail="Brew your first cup" \
  --set day14Detail="Try a new blend" \
  --set day30Detail="Pick your favorite" \
  --set offerLine="WHOLE BEAN COFFEE" --set price='$24 / 30 CUPS' \
  --set cta="Shop coffee"
```

Open `out/coffee/renders/` for the PNG and WebP images. The folder above it holds a copy of the photo, browser previews and a list of the sizes and colors used. Choose a new output folder for each product.

## Choose your sizes

The command makes all four sizes by default. To make just the social ads, add `--ratios 1:1,4:5,9:16`. For the cover alone, use `--ratios 16:10`.

- `variant-1x1` is a 1080 × 1080 square for Facebook or Instagram.
- `variant-4x5` is a 1080 × 1350 portrait for the feed.
- `variant-9x16` is a 1080 × 1920 vertical ad. It leaves space on the right and at the bottom for TikTok buttons and captions.
- `cover` is a 1200 × 750 landscape preview. Its WebP stays within 120 KB.

## Match your shop

Choose a look with `--theme`. Add your brand’s hex color, such as `--accent "#14636B"`, to change the icons and button. Text colors adjust for contrast.

- `nordic-clinical` pairs cool white with deep teal. This is the starting look.
- `botanical-linen` uses warm paper, leaf green and a serif headline.
- `sunrise-wellness` pairs soft ivory with burnt orange.
- `slate-studio` pairs stone gray with slate blue.
- `obsidian-night` pairs charcoal with pale mint.

## Change the words

Use `--set key=value` for each change. Keep the headline to a few words and each card to a short phrase. Use single quotes around a price to keep the dollar sign.

- Change the name at the top with `brand` and the caption under the photo with `productName`.
- Set the small banner with `eyebrow` and the main message with `headline`.
- Pair `day1Title` with `day1Detail`, `day14Title` with `day14Detail` and `day30Title` with `day30Detail`. The headings start as DAY 1, DAY 14 and DAY 30.
- Set the bottom bar with `offerLine`, `price` and `cta` for the button.

To save a full set of words, copy [the sample text](references/defaults.json), edit it and pass `--data ./my-copy.json`. Individual `--set` changes take priority. Run `node scripts/create.mjs --help` for all options.

## Before you post

Review the [sample cover](assets/cover.webp) for the NORD example. Replace the sample price, serving count and benefit claims with details you can verify for your product. If you cannot support a result by a specific day, describe a routine step instead.

Each export checks for cut-off text, overlaps and space for TikTok controls. If a check fails, shorten the named text and run the command again. Review the finished images before sharing them.

[Local setup](references/hosts.md) · [Licenses and credits](references/third-party-notices.md)
