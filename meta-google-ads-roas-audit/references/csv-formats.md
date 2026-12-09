# Paid Media Campaigns Input Contract

One UTF-8 CSV row per campaign, ad set, or creative inside a consistent reporting window and currency.

## Canonical Columns

| Column | Required | Format | Description |
| --- | --- | --- | --- |
| `date` | Yes | `YYYY-MM-DD` | Reporting end date (or daily date) in ISO format. |
| `channel` | Yes | Text | Ad platform (`Meta Ads`, `Google Ads`, `TikTok Ads`, or another paid channel). |
| `campaign_id` | Recommended | Text | Stable campaign identifier (falls back to `campaign_name` if omitted). |
| `campaign_name` | Yes | Text | Human-readable campaign name. |
| `ad_set_name` | Optional | Text | Ad set, ad group, or asset group name. |
| `creative_name` | Optional | Text | Creative, ad, or product group label. |
| `funnel_stage` | Optional | Text | `prospecting`, `retargeting`, `brand_search`, `shopping`, or `retention`. |
| `impressions` | Yes | Integer ≥ 0 | Total ad impressions served. |
| `reach` | Optional | Integer ≥ 0 | Unique people reached (used to derive frequency when `frequency` is omitted). |
| `clicks` | Yes | Integer ≥ 0 | Link clicks or ad clicks. |
| `spend` | Yes | Decimal ≥ 0 | Total ad spend in reporting currency (e.g. `1920.00`; currency symbols and thousands commas are stripped automatically). |
| `conversions` | Yes | Integer ≥ 0 | Attributed purchase conversions. |
| `revenue` | Yes | Decimal ≥ 0 | Attributed purchase conversion value in reporting currency. |
| `frequency` | Optional | Decimal ≥ 0 | Average impressions per person (e.g. `3.90`; leave `0` or blank for Search/Shopping). |

## Platform Export Mapping

`scripts/run.mjs` accepts the canonical columns above and automatically recognizes common native headers from all major ad platforms:

| Platform | How to Export CSV | Automatic Header Mapping |
| --- | --- | --- |
| **Meta Ads Manager** | Ads Manager → Ads or Ad Sets tab → Columns: Performance → Include `Reach`, `Frequency`, `Link Clicks`, `Purchases`, `Purchase Conversion Value` → Reports → Export Table Data (`.csv`). | `Reporting Starts` → `date`, `Campaign Name` → `campaign_name`, `Ad Set Name` → `ad_set_name`, `Ad Name` → `creative_name`, `Amount Spent (USD)` → `spend`, `Purchases` → `conversions`, `Purchase Conversion Value` → `revenue`, `Frequency` → `frequency`. |
| **Google Ads** | Campaigns or Ad Groups view → Segment by desired date window → Download → `.csv`. Include `Impr.`, `Clicks`, `Cost`, `Conversions`, `Conv. value`. | `Day` → `date`, `Campaign` → `campaign_name`, `Ad group` → `ad_set_name`, `Impr.` → `impressions`, `Cost` → `spend`, `Conv.` → `conversions`, `Conv. value` → `revenue`. |
| **TikTok Ads Manager** | Campaign → Ad Groups or Ads tab → Custom Columns with `Cost`, `Impressions`, `Reach`, `Frequency`, `Clicks (Destination)`, `Complete Payment`, `Complete Payment Value` → Export CSV. | `Campaign Name` → `campaign_name`, `Ad Group Name` → `ad_set_name`, `Ad Name` → `creative_name`, `Cost` → `spend`, `Complete Payment` → `conversions`, `Complete Payment Value` → `revenue`, `Frequency` → `frequency`. |
| **Shopify Analytics (Cross-check)** | Analytics → Reports → Sales attributed to marketing → Export total net sales for the same window and pass via `--store-revenue <amount>` for true Store Blended MER. | Used as the optional `--store-revenue` denominator for Blended MER. |
| **WooCommerce / Amazon / Etsy** | Export store net sales for the same window to verify blended MER alongside your paid ad exports. | Pass combined net sales via `--store-revenue <amount>` without exposing customer PII. |

## Metric & Decision Rules

- **Exact Integer-Cent Math**: All spend, revenue, gross profit, contribution profit, CPA, CPC, and budget reallocation figures are computed in integer minor units (`BigInt` cents) to eliminate rounding drift.
- **Break-Even ROAS**: `100 / gross_margin_pct` (e.g. `65%` gross margin = `1.54x` break-even ROAS).
- **Contribution Profit**: `(attributed_revenue × gross_margin_pct) - ad_spend`.
- **Wasted Spend Kill List**: `conversions = 0` AND `spend >= wasted_threshold` (default `$150.00`).
- **Creative Fatigue Watchlist**: `frequency >= 3.2` AND (`CTR < 1.10%` OR `ROAS < target_roas`).
- **Budget Reallocation Actions**:
  - `pause`: Zero conversions above wasted-spend threshold, or severe loss-making spend well below break-even ROAS.
  - `refresh`: High-frequency fatigued creative or below-break-even campaign that still converts and needs new hooks/assets.
  - `scale`: Profitable winners meeting target ROAS (`≥ 2.50x` default) with `≥ 5` conversions and healthy frequency — allocated reclaimed budget up to a `+30%` stability cap.
  - `hold`: Profitable campaigns above break-even ROAS that are steady and below the scaling threshold.
