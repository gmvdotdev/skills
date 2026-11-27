# Inventory snapshot contract

Provide `as_of, sku, title, location, on_hand, inbound, inbound_date, daily_30d, unit_price, unit_cost, lead_days`. Use dates in YYYY-MM-DD, USD dollar amounts, and base units. Use confirmed inbound stock as a single dated tranche. Snapshot dates are consistent per run. If inbound has several dates, run a separate planning scenario for each or use the conservative fully-available date.

| Source | Preparation |
| --- | --- |
| Shopify | Join Inventory SKU/location and available stock to 30 days of product sales. Add transfer arrival, landed unit cost and supplier lead time. |
| Amazon | Join FBA/merchant inventory and inbound shipments to ordered units and fulfillment location. |
| Etsy | Bring quantity and SKU from Listings. Join order item history and supplier data. |
| TikTok Shop | Use Seller SKU/warehouse inventory. Join shipping commitments and trailing item sales. |
| WooCommerce | Use product SKU/stock quantity and location or warehouse export. Join line sales and open purchase orders. |

Estimate daily units as trailing units divided by 30, with up to six decimal places. ABC ranks by demand × 30 × selling price. A and B include the line that crosses cumulative 80% and 95%, respectively. Stockout uses the first gap before or after inbound. Reorder covers lead time plus seven days, nets inbound due during lead time, and rounds up. Excess units exceed 90 days of sales and are valued at cost. Zero velocity and projections more than 100 years out leave the runout date blank.
