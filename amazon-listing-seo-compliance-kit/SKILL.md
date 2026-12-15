---
name: amazon-listing-seo-compliance-kit
description: "Check your Amazon listings for title, bullet, and claim problems. Get shorter search terms that fit Amazon’s byte limit and a prioritized list of fixes."
license: MIT
---

# Amazon listing SEO and compliance kit

Find the Amazon listings that need attention first. See what shoppers read on mobile, spot risky claims, and get cleaner search terms you can review before updating your listings.

## What you get

- **`dashboard.html`** shows the catalog score, suppression risk, search-term overflows, and the first fix for each listing. Open it in a browser.
- **`backend-keywords-rewrite.csv`** gives you a spreadsheet-safe sheet of proposed search terms, byte counts, and removed wording. Match rows by SKU, then copy approved values into the search-term field of your Seller Central category template.
- **`listing-audit.json`** records each listing’s four scores, evidence, and suggested fixes.

## Path 1 · Export from a connected catalog

Use a connected Seller Central workspace, Amazon MCP, or Amazon plugin with read-only catalog access. Ask it to export the listings for one marketplace, including titles, five bullets, search terms, image size, and A+ Content status if available. Save the export locally and map it to the [CSV contract](references/csv-contract.md). Leave unavailable fields blank. Then run the local audit from the skill directory with Node.js 20 or later.

```sh
node scripts/run.mjs --input /path/to/amazon-listings.csv --out ./out
```

## Path 2 · Use a local file or try the sample

Use a Seller Central catalog CSV you already have, or try the bundled 12-listing sample. Make a working copy when renaming columns. The default output folder is `./out`. Use a fresh folder for each run.

```sh
node scripts/run.mjs --input assets/sample-amazon-listings.csv
```

## How the audit scores listings

Each listing starts with 25 points in each of four areas. The audit deducts points for flagged title and mobile wording, bullet readability and coverage, backend search terms, and claim and content readiness. The rewrite keeps useful terms in source order and counts every UTF-8 byte, including spaces and accents. The [CSV contract](references/csv-contract.md) explains how to identify a primary product phrase and supply competitor brands and EPA registration details.

## Read-only boundaries

The local audit costs $0. It reads the selected file offline and writes three new reports. It leaves the source file intact and uses no account credentials. Review claims and changes against your product category and marketplace rules before using them. The risk labels are review priorities.

See [host options](references/hosts.md) for connected and local workflows, and the [Sidekick prompt](references/sidekick-prompt.md) for Shopify Marketplace Connect and cross-channel reviews.
