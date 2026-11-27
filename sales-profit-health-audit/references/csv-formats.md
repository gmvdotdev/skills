# Orders input contract

One UTF-8 CSV row per merchandise line, with each order ID unique across sources and repeated for additional lines in the same order. Use ISO `date` and normalized `order_id, date, sku, channel, market, gross_sales, discount, refund, payment_fee, cogs`. Amounts are nonnegative USD dollars with up to two decimal places. Attribute merchandise refunds to order date. Use actual fees and net recognized cost for returned units.

| Source | Map to this contract |
| --- | --- |
| Shopify | Order Name and Created at → ID/date. Lineitem SKU, price × quantity, line discounts and line refund allocations → SKU/gross/discount/refund. Join payments fees and item costs. |
| Amazon | Amazon order ID, purchase date and seller SKU → identifiers. Derive pre-discount merchandise gross with the order and item promotion fields. Join settlement refund/fee lines by order and SKU. |
| Etsy | Order ID, Date Paid and SKU → identifiers. Use pre-discount item totals and join payment account fees and refunds. |
| TikTok Shop | Order ID, Created Time and Seller SKU → identifiers. Reconcile item prices, seller-funded discounts, returns and settlement fees. |
| WooCommerce | Order ID, Date and SKU → identifiers. Use line subtotal before coupons, allocated coupon/refund totals and gateway fees. |

Normalize taxes, shipping, currency and missing fields before running. The newest date anchors two adjacent inclusive 7-day windows. Net sales are gross less discounts and refunds. Gross profit is net less COGS. Contribution further deducts fees. AOV uses distinct orders. Refund rate uses sales before refunds as its denominator. Flags use negative SKU gross profit, channel refund rate ≥12% and a net sales decline of ≥10%.
