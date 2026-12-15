# Product page input contract

Use a UTF-8 `.json`, `.html`, or `.htm` file up to 5 MiB. Each report covers one product detail page (PDP), one market, and USD. Supply the last 30 days of aggregate measurements for the same page. Omit unmeasured data or use `null` for analytics and individual signal values.

## JSON snapshot

All four top-level fields are optional. For a complete review use `product`, `analytics`, and `signals`. Add `html` if you have a saved product page. See the [bundled sample](../assets/sample-pdp-teardown.json) for a combined input.

| Field | Expected values |
| --- | --- |
| `product` | Object with `name`, `headline`, and `ctaLabel` as text up to 240 characters. `priceUsd` is the payable USD price. |
| `analytics.monthlySessions` | Nonnegative integer count of eligible sessions that viewed the page over 30 days. Use only the traffic eligible for the planned split. |
| `analytics.conversionRatePct` | Purchase conversion as a percentage, such as `"2.35"` for 2.35%. The runner accepts 0–100 and up to two decimal places. |
| `analytics.aovUsd` | Mean USD order value for the same population. Supply exact decimal dollars such as `"76.50"`, with up to two decimal places. |
| `analytics.addToCartSessions`, `analytics.checkoutSessions` | Optional nested session counts, measured from the same eligible traffic. If express checkout skips a stage, omit the affected counts or use a consistently defined funnel. |
| `signals` | Array of unique `{ "id": "…", "value": … }` observations. A missing or `null` value is unassessed. Set `false` only for a confirmed gap. An optional `hypothesis` string of up to 500 characters supplies your own wording for a confirmed gap. |
| `html` | Saved HTML markup as a string. Structured observations take precedence. An explicit `null` signal keeps an observation unassessed even when the HTML contains an inferred value. |

Price and order value accept decimal strings or decimal JSON numbers. Use strings to preserve exact values with many digits. Cent totals above the JSON safe-integer limit are decimal strings. The CSV always uses exact decimal USD values. Funnel stage percentages use the PDP session denominator and are rounded to two decimals.

## Evidence and scoring

Boolean evidence uses `true`, `false` or `null`. Use integers for counts and steps. `tap-target-px` is the smallest clickable dimension among the primary purchase and variant controls. For inapplicable features, use `null` and explain the context when sharing the report. The report awards only confirmed points and shows its evidence coverage separately. It assigns a grade and tier only when every point was assessed. Score bands start at 90 (A), 80 (B), 70 (C), 60 (D) and 0 (F). These are score bands for this rubric.

| Pillar | Signal IDs and points |
| --- | --- |
| Value and price clarity (18) | `outcome-headline` 4, `price-clarity` 4, `above-fold-variants` 3, `primary-cta` 4, `uncluttered` 3 |
| Buy-box and mobile ease (16) | `sticky-mobile-cta` 5, `variant-stock` 2, `selection-help` 2, `express-checkout` 2, `tap-target-px` 3 (at least 44), `required-steps` 2 (at most 2) |
| Reviews and social proof (15) | `verified-review-count` 4 (at least 1 visible verified review), `star-distribution` 3, `review-media` 4, `review-filters` 4 |
| Shipping, returns and buying questions (15) | `delivery-near-cta` 5, `returns-near-cta` 4, `shipping-threshold` 3, `buy-box-faq` 3 |
| Gallery and scannable benefits (14) | `gallery-hero`, `gallery-lifestyle`, `gallery-scale`, `gallery-detail`, `gallery-video` (2 each), `benefit-bullets` 4 (3 to 5) |
| Bundles, subscriptions and order value (12) | `tiered-bundle` 5, `subscription-terms` 4, `complementary-cross-sell` 3 |
| Page speed and outside scripts (10) | `lcp-seconds` 3 (at most 2.5), `cls` 2 (at most 0.10), `third-party-scripts` 2 (at most 12), `hero-preload` 2, `gallery-lazy` 1 |

`price-clarity` covers the payable price plus the applicable quantity, unit price or compare-at context. Assess first-screen visibility on mobile. `subscription-terms` covers savings, cadence and cancellation. `gallery-lazy` covers below-fold gallery images, and `hero-preload` covers the initial product image. Use measured mobile LCP and CLS, preferably the 75th percentile for the product page. For the script count, prefer the measured number of outside scripts loaded on that page over static markup.

## HTML snapshots

The runner reads the file as text. It extracts the first heading, the product title and price from conventional metadata when present, and recognizable purchase button copy. The following neutral markers let you preserve confirmed observations in a snapshot:

```html
<button type="button" data-pdp-cta="buy">Add to bag</button>
<section data-pdp-signal="sticky-mobile-cta" data-pdp-value="false"></section>
<div data-pdp-signal="benefit-bullets" data-pdp-value="3"></div>
<img data-pdp-gallery="lifestyle" data-pdp-below-fold loading="lazy" alt="Serum in a morning routine">
```

`data-pdp-signal` uses the IDs above. Omit `data-pdp-value` for a boolean `true`. The first valid marker for each ID wins. `data-pdp-gallery` recognizes `hero`, `lifestyle`, `scale`, `detail`, and `video`. For the marked hero, the same `src` and image preload `href` are treated as a match. The runner checks `loading="lazy"` for marked below-fold images. With a canonical or page metadata URL, it counts script source tags whose origin differs from the page origin, including repeated tags. This count covers static markup only. Mark observed behavior explicitly or use structured JSON when layout, performance, accessibility or availability depends on the live page. HTML alone contains no purchase analytics.

## Experiment sizing and sales scenarios

ICE is `impact × confidence × ease ÷ 10`. Ties sort by points at risk and then by signal ID. The report ranks confirmed gaps. Critical leaks are the highest-ranked gaps worth at least four points and any measured LCP gap, up to five in total. Quick wins are the first five ranked gaps with ease of eight or higher.

The minimum detectable effect is a 20% relative increase in purchase conversion. Let `p0` be baseline, `p1 = 1.2 × p0`, and `p̄ = (p0 + p1) / 2`. For equal arms, two-sided 5% significance and 80% power, the normal approximation gives this target per arm:

```text
ceil((1.96 × √(2 × p̄ × (1 − p̄)) + 0.84 × √(p0 × (1 − p0) + p1 × (1 − p1)))² / (p1 − p0)²)
```

The runner uses exact integer arithmetic for the ceiling of this approximation and computes days as `ceil(2 × target per arm × 30 ÷ monthly sessions)`. More than 42 days triggers sequential ship-and-measure. Ship one change, use comparable time periods, and track both purchase conversion and the guardrail. Seasonal effects and traffic changes can explain before-and-after differences. Missing, zero-traffic, or out-of-range test baselines require measurement before sizing. For split tests, allow at least two full weekly cycles and time for purchases to mature even if the sample can arrive sooner.

Each test shows low and base **modeled estimates**. Incremental sales equal monthly eligible sessions × baseline purchase rate × assumed relative lift × USD order value, rounded half up to the cent once. The implied purchase rate is capped at 100%. The model holds traffic and order value steady. Scenarios apply to individual tests and should never be summed or treated as guaranteed results. Without sessions, baseline conversion, or order value, estimates remain blank.
