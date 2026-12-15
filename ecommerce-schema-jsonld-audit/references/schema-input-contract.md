# Snapshot and scoring contract

## Supported files

Use one UTF-8 regular file up to 5 MiB. Symbolic links are refused. Supply one market per run.

- A saved `.html` or `.htm` page counts as one URL. The forward-only scanner reads inline `application/ld+json` scripts. It does not run scripts, render templates, load URLs or infer prices from surrounding text.
- JSON may be a single Product, ProductGroup, graph, page object or an array of those. Wrap a catalog in `{ "store": "...", "defaults": {}, "records": [...] }` or use `pages` instead of `records`.
- A page contains `url`, optional `sku`, optional `visiblePrice` and either `html` or `jsonLd`. The latter accepts a node, a JSON string or an array of blocks. Include malformed JSON as a quoted block or within HTML for an inline finding. A malformed outer export cannot be read.
- Repeated URLs combine in input order. Supply a unique canonical URL per page. Without one the product or first offer URL is used, then a numbered label. Wrap a multi-node page in one `jsonLd` array or `@graph`. Separate top-level records without shared URLs are distinct pages.
- Use compact Schema.org property names and an HTTPS Schema.org context. Local graph references such as `{"@id":"#offer"}` resolve to typed graph nodes. No remote contexts or general JSON-LD expansion. The first product root supplies the scoring and draft baseline. Additional roots are compared for collisions. Linked group variants are evaluated individually.

Minimal example with deliberate gaps

```json
[
  {
    "url": "https://shop.example/products/rose",
    "visiblePrice": "32.00",
    "jsonLd": {
      "@context": "https://schema.org",
      "@type": "Product",
      "name": "Rosewater Mist",
      "sku": "RWM-100",
      "image": ["https://shop.example/rose.jpg"],
      "offers": {
        "@type": "Offer",
        "price": "32.00",
        "priceCurrency": "USD",
        "availability": "https://schema.org/InStock"
      }
    }
  }
]
```

For the full structure see [the sample](../assets/sample-schema-catalog.json). Twelve observed blocks map to ten URLs. The first two pages are benchmarks. The group at the end has two sizes.

## Evidence and drafts

- Use decimal strings for precision, especially for visible prices. Numeric amounts are also accepted. No currency symbols or grouping separators. A single page price applies to each offer of that product. When prices vary, use ProductGroup with one Product per variant and optional `visiblePrice` on each variant. A page-level `variants` list can supply known Products for a missing group. Do not infer a variant family from colliding blocks.
- Supply `defaults.hasMerchantReturnPolicy` and `defaults.shippingDetails` only when each object applies across the audited market. Their keys mirror Offer properties. Shipping rate values may be numbers such as 0 and 5.95 or strings such as "5.95". Supply QuantitativeValue ranges in days for handling and transit. Return policy categories accept finite windows, unlimited windows and returns not permitted, as full HTTPS Schema.org URLs.
- Defaults fill drafts only. Review the `patches` array by URL. Each `patch` is a JSON-LD object with selected product and offer fields. Merge relevant fields into the authoritative existing graph. Keep unrelated identifiers, links and verified review data intact. Resolve competing sources first. Drafts never generate review evidence. Unknown facts use `TODO_REPLACE_*`. A placeholder is valid JSON text and still requires human input. For missing GTINs use a verified applicable identifier or omit the field. Never publish placeholder values.
- Use a JSON serializer safe for HTML scripts in Liquid. Do not concatenate raw strings. Re-audit a saved preview after review. A page without recoverable product evidence gets findings only.

## Interpretation

The six pillars award 20 points for identity, 20 for offers, 18 for returns, 18 for shipping, 14 for review integrity and 10 for graph hygiene. Each failed rule costs points once per page even across multiple offers. The catalog score is the page mean. A starts at 90, B at 80, C at 70 and D at 60. Lower scores receive F.

The two pass estimates are conservative local checks. Both need a named product in a recognized context, coherent group structure where relevant, and no broken script, conflicting product or suspicious review evidence. Merchant listings check HTTPS image arrays and typed offers with positive matching prices, recognized selling currencies, availability and no expired date. Product snippets check for a usable offer, aggregate rating or review. Missing optional ratings carry no penalty. Policy and shipping gaps reduce completeness separately. The headline rate counts pages passing both divided by all pages. Dates use the UTC run day.

A GS1 check digit cannot establish identifier ownership. These checks cannot establish crawlability, policy truth, review authenticity or Google placement. Confirm issues against the matching visible storefront. The CSV ranks suspected review problems, errors and then warnings. Spreadsheet-sensitive cells have a protective leading apostrophe.
