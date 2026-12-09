---
name: meta-google-ads-roas-audit
description: "Audit Meta Ads, Google Ads, and TikTok Ads CSV exports offline to pinpoint wasted spend, creative fatigue, contribution profit, and a prioritized budget reallocation plan."
license: MIT
---

# Meta, Google & TikTok Ads ROAS Audit

Turn raw campaign exports from **Meta Ads Manager**, **Google Ads**, and **TikTok Ads Manager** into a board-ready paid media audit in seconds — 100% locally on your computer with zero API keys, zero subscriptions, and zero ad-account write access.

## What You Get

- **`dashboard.html`** — Print-ready executive Paid Media Audit Dashboard featuring blended ROAS & MER KPI cards, Channel Efficiency Matrix (Meta vs Google vs TikTok), Wasted Spend Kill List, Creative Fatigue Watchlist, and Budget Reallocation Plan.
- **`budget-reallocation.csv`** — Spreadsheet-safe campaign action sheet (`pause`, `refresh`, `scale`, `hold`) with exact current spend, recommended budget delta, proposed spend, and rationale.
- **`report.json`** — Complete structured audit summary with exact cent-level accounting, channel benchmarks, fatigue alerts, and projected profit lift.

## How to Export Your Ad Data (Multi-Channel Guide)

Export the same date range (for example, the last 14 or 30 days) in one reporting currency:

1. **Meta Ads Manager**: Open **Ads Manager** → select the **Ads** or **Ad Sets** tab → include `Campaign Name`, `Ad Set Name`, `Ad Name`, `Impressions`, `Reach`, `Frequency`, `Link Clicks`, `Amount Spent`, `Purchases`, and `Purchase Conversion Value` → click **Reports → Export Table Data (.csv)**.
2. **Google Ads**: Open **Campaigns** or **Ad Groups** → verify `Impr.`, `Clicks`, `Cost`, `Conversions`, and `Conv. value` columns are visible → click **Download → .csv**.
3. **TikTok Ads Manager**: Open **Campaign → Ads** (or **Ad Groups**) → enable `Impressions`, `Reach`, `Frequency`, `Clicks`, `Cost`, `Complete Payment`, and `Complete Payment Value` → click **Export**.
4. **Shopify / WooCommerce / Amazon / Etsy Store Cross-Check (Optional)**: Note your total store net sales for the same date window and pass `--store-revenue <amount>` to calculate true Store Blended MER alongside platform-reported ROAS.

## Unified Input Columns

Map multi-channel exports into one CSV (or pass a single native Meta, Google, or TikTok export directly — standard platform column headers are recognized automatically). See [the full column contract](references/csv-formats.md) for all aliases.

| Column | Required | Example |
| --- | --- | --- |
| `date` | Yes | `2026-11-29` |
| `channel` | Yes | `Meta Ads`, `Google Ads`, `TikTok Ads` |
| `campaign_id` | Recommended | `META-101` |
| `campaign_name` | Yes | `Prospecting Broad - Vitamin C` |
| `ad_set_name` | Optional | `Broad US Women 25-54` |
| `creative_name` | Optional | `Clinical 3-Reasons Carousel v2` |
| `funnel_stage` | Optional | `prospecting`, `retargeting`, `shopping`, `brand_search` |
| `impressions` | Yes | `148200` |
| `reach` | Optional | `70570` |
| `clicks` | Yes | `3482` |
| `spend` | Yes | `1920.00` |
| `conversions` | Yes | `108` |
| `revenue` | Yes | `7344.00` |
| `frequency` | Optional | `2.10` |

## Run the Audit Locally

### Option 1 · Try with the bundled 32-campaign DTC dataset

```sh
node scripts/run.mjs --input assets/sample-ad-campaigns.csv --out ./out
```

### Option 2 · Audit your own store's ad exports

```sh
node scripts/run.mjs \
  --input /path/to/your-campaigns.csv \
  --out ./out/paid-media-audit \
  --gross-margin 65 \
  --target-roas 2.5 \
  --wasted-threshold 150 \
  --fatigue-frequency 3.2
```

Optional flags:
- `--gross-margin <pct>`: Your product gross margin percentage (default `65`, setting break-even ROAS to `1.54x`).
- `--target-roas <x>`: Target ROAS for scaling winners (default `2.5`).
- `--wasted-threshold <amount>`: Minimum spend with zero conversions to flag on the Kill List (default `150`).
- `--fatigue-frequency <num>`: Ad frequency threshold for Creative Fatigue alerts (default `3.2`).
- `--min-ctr <pct>`: Minimum CTR benchmark used with frequency to spot creative burnout (default `1.1`).
- `--store-revenue <amount>`: Optional total store net sales for the same window to compute Store Blended MER.
- `--currency <ISO>`: 3-letter reporting currency code (default `USD`).

## Read-Only Safety & Privacy Guarantees

- **100% Read-Only**: Never connects to Meta, Google, TikTok, or Shopify write APIs, never pauses ads, and never alters live campaign budgets.
- **100% Offline ($0 Cost)**: Runs strictly on your local computer with Node.js 20+ and zero external network calls or third-party fees.
- **No Customer PII Required**: Only aggregated campaign performance metrics are read. Your source CSV is never modified, and output files are written only to a fresh output folder.
- **Human Review First**: Review `dashboard.html` and `budget-reallocation.csv` and verify platform attribution windows before updating live budgets.

## Shopify Sidekick Prompt Edition

**Prompt-only · No local scripts · Read-only** — If you prefer to run a quick audit inside Shopify Admin without exporting files, paste this prompt into Shopify Sidekick (see also [references/sidekick-prompt.md](references/sidekick-prompt.md)):

> Draft a read-only paid media efficiency and ROAS audit for {{store_name}} covering {{date_range}} in {{currency}}. Use Shopify Marketing Analytics and Attribution reports for Meta Ads, Google Ads, and TikTok Ads, and compare attributed ad revenue against total store net sales to compute blended MER.
> Assume an average product gross margin of {{gross_margin_pct}}% (break-even ROAS = 100 / {{gross_margin_pct}}) and a scaling target ROAS of {{target_roas}}x. Flag any campaign or ad set with at least {{wasted_spend_threshold}} in spend and zero attributed orders as a Wasted Spend Kill List candidate.
> Highlight campaigns showing declining click-through rate or rising ad frequency above 3.2x for creative refresh. Group findings into a Channel Efficiency Matrix (Meta vs Google vs TikTok) and a prioritized Budget Reallocation Plan labeled Pause, Refresh, Scale, or Hold with estimated contribution profit impact. Keep all campaigns, budgets, and store records completely unchanged.

[Host setup](references/hosts.md) · [CSV column contract](references/csv-formats.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
