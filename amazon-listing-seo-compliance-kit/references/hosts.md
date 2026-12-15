# Where to run the audit

## Connected Amazon catalog

In a host with read-only Seller Central, Amazon MCP, or Amazon plugin access, select one marketplace and download the available catalog fields. Use an existing connection with listing read permissions. Ask which fields the export includes, especially generic search terms, main image dimensions, and A+ Content status. Add known values from your own records, map the headings using the [CSV contract](csv-contract.md), and run the audit locally. Ask the host for a local file when it can return one.

## Local computer

From the skill directory, run `node scripts/run.mjs --input /path/to/listings.csv --out ./audit-results` with Node.js 20 or later. Open `dashboard.html` in any modern browser. Use the bundled sample to try the workflow without access to a seller account.

## Shopify Sidekick and Marketplace Connect

Use the [Sidekick prompt](sidekick-prompt.md) for a read-only review of connected product data. Match marketplace listings to Shopify variants by seller SKU and use ASIN as a marketplace cross-check. Compare shared product facts, image readiness, and channel-specific titles, bullets, and claims. Flag fields you cannot see. Export approved read-only data to run the exact byte audit locally.
