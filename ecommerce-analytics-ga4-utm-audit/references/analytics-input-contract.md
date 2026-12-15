# Analytics snapshot contract

Start with the [complete fictional example](../assets/sample-analytics-snapshot.json). Supply one UTF-8 JSON object in a regular file up to 5 MiB. Each of the four required arrays accepts 0–10,000 objects. Empty arrays signal gaps. Use the same reporting dates, time zone and currency throughout.

## Store and sales

- `store` is an optional display name. `storeDomain` and `checkoutDomain` are hostnames without paths or protocols. Use the store hostname twice for same-host checkout.
- `currency` is an uppercase ISO 4217 code supported by the local Node runtime. Use only amounts expressible in hundredths. Prefer decimal strings like `"19.95"` with up to 24 integer digits and two fractional digits. Numeric amounts above one trillion require strings. Use final unit prices after discounts. No symbols, grouping separators or currency conversion.
- `valueBasis` defaults to `merchandise`. Compare `value` to the sum of price × quantity and record tax and shipping separately. For an export that already includes both charges, select `order_total`. Then the expected value is the item sum plus tax plus shipping. Use the same basis for every event and order.
- `orders` contains `transaction_id` (unique nonempty string), `currency` and positive `revenue`. Use the same anonymous ID in purchases. Invalid orders stop the run because the comparison needs a reliable baseline.
- `events` contains captured dataLayer pushes in observation order. Each has `event` and an `ecommerce` object. Include `view_item`, `add_to_cart`, `begin_checkout` and `purchase`. Coverage is measured across the snapshot, without inferring individual visits. Other events are inspected for personal data only.

```json
{
  "event": "purchase",
  "ecommerce": {
    "transaction_id": "SA-8401",
    "currency": "USD",
    "value": "148.00",
    "tax": "9.62",
    "shipping": "0.00",
    "items": [
      { "item_id": "TR-01", "item_name": "Tempo Road Runner", "price": "148.00", "quantity": 1 }
    ]
  }
}
```

All four events need a positive value, matching currency and a nonempty items array. Item IDs and names are nonempty strings, prices are nonnegative and quantities are positive safe integers. Item currency, if supplied, must match. Omitted charges count as zero. A purchase also needs a transaction ID. Use a string such as `"NaN"` to represent an invalid captured amount in valid JSON.

## Links, sessions and consent

- `campaigns` contains an absolute HTTP(S) `url` and boolean `internal`. Set it to true for a link placed on your own site. Incoming campaign links should have lowercase `utm_source` and `utm_medium`. Internal promotions should have no UTMs. Link and event numbers start at one.
- `sessions` contains `source`, `medium` and nonnegative safe integer `count`. Use domain names as referral sources. The possible dark-social share combines `(direct)` / `(none)` and rows with `(not set)` in either field. Above 30% triggers review. This is an audit heuristic. Direct visits can be genuine. Store or checkout referrals trigger a separate check.
- `consentMode.sequence` lists commands in capture order, for example `["default","config","update"]`. The first default must precede the first config. Under `consentMode.defaults`, supply `EEA` and `UK` objects with effective initial values for `ad_storage`, `analytics_storage`, `ad_user_data` and `ad_personalization`. Each is `"denied"` or `"granted"`. The audit expects all four denied in both regions. Missing or unrecognized states are flagged.
- `tags.measurementIds` lists GA4 destination fires on one page load, retaining repeats. `tags.linkerDomains` lists hostnames including the checkout host for cross-domain checkout. Set `tags.serverSideParity` and `tags.conversionApiParity` to true only after confirming IDs and values agree across corresponding receipts. False or absent means unverified.
- Replace personal details with dummy text before export. Keep field names to test for exposure. The scanner looks for common contact fields, email markers and phone patterns, including nested event fields. It may miss unusual formats or flag harmless fields. Reports omit raw links and event payloads but include store and order labels.

## Reading the scorecard

The five pillars start at their maximum. Findings subtract points per occurrence down to zero within each pillar. P0 indicates a blocker, P1 a correction and P2 a quick win. Review blockers regardless of grade.

| Pillar | Maximum | Deductions in points |
| --- | ---: | --- |
| Funnel | 28 | Absent step 7, currency mismatch or invalid value 5, missing currency, invalid items or calculation mismatch 4, invalid charges 3 |
| Transactions | 22 | Critical gap 8, duplicate ID group 7, missing ID or order baseline 6, invalid purchase value 5, warning gap 4, unmatched or mismatched order 3 |
| UTM | 20 | Personal query data 5, internal tags or no campaigns 4, self-referral or no sessions 3, each missing source or medium, mixed-case link, inconsistent session casing, invalid URL or elevated direct share 2 |
| Consent | 16 | Personal event data 6, unverified command order 4, each missing or non-denied signal 3 |
| Tags | 14 | Invalid or duplicate destination or missing checkout linker 5 each, unverified parity 2 each |

A starts at 90, B at 80, C at 65 and D at 50. Lower scores receive F.

Revenue uses integer cents. Large results beyond safe integer range are returned as decimal strings. Raw GA4 revenue sums valid purchase values including repeats and ID-less purchases. A missing currency is flagged and assumed to be the store currency. Invalid values or explicit foreign currencies are excluded. The deduplicated view retains the first countable value per trimmed ID and all ID-less purchases. This estimates tracking exposure from captured events. It cannot establish the final amount GA4 reported.

`differenceCents` is raw GA4 minus store. `ga4DiscrepancyBps` is the absolute gap × 10,000 divided by store revenue, rounded half up, or null without a baseline. The unrounded gap triggers a warning above 5% and a critical finding above 12%. Exactly 12% remains a warning. The bundled capture has 13 purchase fires for 12 orders. Its $148.00 excess disappears after deduplication.
