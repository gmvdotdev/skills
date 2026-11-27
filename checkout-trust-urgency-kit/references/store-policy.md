# Shipping and trust policy contract

Set `brand, currency, market, threshold, cutoff, timezone, businessDays, closedDates, guarantee, returns, delivery, payments, cart`. Use decimal currency, a local 24-hour HH:MM cutoff, an IANA timezone, weekdays numbered Sunday 0 through Saturday 6, and YYYY-MM-DD closure dates. Cart items require `sku, name, price, quantity`. Optional `scenarios` use market and cart subtotal. The shipping estimate uses subtotal without shipping or duties and caps progress at 100%.

Set `previewAt` to an ISO datetime for a repeatable scenario, and `previewFrozen: true` for an entirely fixed fixture. Without a specified clock the HTML countdown uses live time. The generated Shopify section always uses real time, and skips closed dates, weekends and nonexistent local cutoff times. It checks the supplied currency and the optional ISO alpha-2 `countryCode` against Shopify localization. Progress and cutoff start switched off and require a matching country code. Enable it solely on templates and stores with the applicable market policy. Confirm market routing and cart drawer refresh in the actual theme.

Add the section in a draft cart or product template in the Shopify Theme Editor. The Checkout and accounts editor is a separate surface. In WooCommerce use the generated policy and preview as the handoff for a custom cart/PDP block.

[Shopify theme structure](https://help.shopify.com/en/manual/online-store/themes/theme-structure)
