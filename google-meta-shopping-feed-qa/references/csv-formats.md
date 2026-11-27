# Shopping feed contract

Use UTF-8 CSV with `id, title, description, price, availability, gtin, mpn, brand, link, image_link, google_product_category, condition, availability_date`. Preserve GTINs as strings. Input dates use YYYY-MM-DD. Feed output uses tab-separated columns and an explicit currency such as `116.00 USD`.

Map the stable merchant SKU or catalog item ID from Shopify, Amazon, Etsy, TikTok Shop or WooCommerce, then supply the advertised market’s price, inventory, canonical landing page, image, manufacturer identifiers and Google category. When multiple offers sell the same product, preserve the stable constituent IDs expected by the destination feed.

The audit applies a shared 50-character ID limit, a 150-character title limit, a nonpromotional editorial check, positive prices, HTTPS product/image URLs, GTIN length and check digit validation, assigned brand/MPN fallback, universal condition values and category syntax. The MPN has no checksum. Validate the taxonomy and exemptions in your destination account. Preorder and backorder require availability date for the Google draft. The Meta draft emits only the validated in-stock/out-of-stock subset. The runner holds unresolved rows and reports before/after changes for normalized fields.

Check all held entries and upload scope before replacing an existing primary feed, where omitted items may be removed. Confirm country, currency, shipping, tax, publication and landing-page requirements in the channel account.

[Google Merchant Center product specification](https://support.google.com/merchants/answer/7052112) · [Meta Product Feed reference](https://developers.facebook.com/docs/graph-api/reference/product-feed/)
