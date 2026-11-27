# Catalog snapshot contract

Use `handle, sku, title, description, seo_title, meta_description, image_alt, price, currency, availability, url, image_url, brand, color`. Availability values are `in_stock`, `out_of_stock`, `preorder`, and `backorder`. Price uses a nonnegative decimal and currency uses ISO 4217. Use factual canonical HTTPS page and image links. Review the result as a catalog patch sheet, mapping its row, SKU and field back to your platform’s edit format.

| Source | Preparation |
| --- | --- |
| Shopify | Use Handle, Variant SKU, Title, Body, SEO Title/Description and Image Alt Text. Join the market-specific storefront offer. |
| Amazon | Use seller SKU, listing title, description, standard price, fulfillment availability and primary image. Keep marketplace-controlled fields marked for review. |
| Etsy | Join listing ID or stable handle, variations, SKU, title, description, availability and the primary image. |
| TikTok Shop | Join seller SKU, title, description and commerce image, then resolve the intended market’s listing URL. |
| WooCommerce | Use slug, SKU, Name, Description, price, In stock and Images. Join metadata from the active SEO provider. |

Eight checks cover title length, handle uniqueness, SKU uniqueness, alt presence, meta-description readiness, SEO-title readiness, description depth and offer completeness. Treat copy thresholds as editorial review settings. Emit Product markup for eligible records, and validate the node on the matching canonical product page after integration.

[Google Product structured data](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)
