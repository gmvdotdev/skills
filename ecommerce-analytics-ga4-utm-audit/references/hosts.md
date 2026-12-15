# Host instructions

## Local agent or terminal

Keep the scripts together. From the skill folder run `node scripts/run.mjs --help` with Node.js 20+. The bundled sample works without a connection. In an agent host, give read access to the chosen file and write access to a fresh report folder only. A plain browser can open the resulting HTML without a web server.

## Connected Shopify, GA4 or analytics host

Only use a connection the merchant has already authorized for reading. Ask for one date range, store time zone, currency and revenue basis. Keep the connector step separate from the offline runner.

- Read paid orders once per order ID. Exclude cancellations and avoid mixing refund-adjusted sales with original purchase events. Replace order IDs with consistent anonymous references on both sides.
- Read session counts grouped by source and medium. Preserve “(not set)” rows and exact link casing. Note which links appeared on the store itself.
- Use a redacted event trace for the four shopping steps. Preserve duplicate purchase fires. An aggregate purchases report cannot establish which browser events fired twice.
- Request the observed consent sequence, effective EEA and UK defaults, GA4 destinations on a single page load, checkout linker hosts and parity checks. Leave unverified settings absent. Do not enable debugging, install anything, open campaign links or test a live checkout.

Map records to the [input contract](analytics-input-contract.md). If access is missing, request a local export or demonstrate the sample separately. Never request passwords, keys or customer profiles. Do not upload reports.

## Shopify Sidekick

Use the [prompt edition](sidekick-prompt.md) for an in-chat review. Shopify reports alone may lack raw events, tag configuration and consent timing. Acknowledge those gaps and avoid scoring unobserved behavior as a pass.
