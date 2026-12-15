# Storefront Motion Kit Contract

This contract defines the JSON configuration consumed by `scripts/run.mjs` to generate `gmv-storefront-motion.liquid`, `motion-audit.json`, and `preview.html`.

## Top-Level Fields

| Field | Required | Description |
| --- | --- | --- |
| `brand` | Yes | Merchant or storefront display name (e.g. `KOVA Studio`). |
| `storeDomain` | Optional | Storefront domain label shown in preview metadata. |
| `currency` | Yes | 3-letter ISO-4217 currency code (e.g. `USD`, `CAD`, `EUR`, `GBP`). |
| `countryCode` | Yes | 2-letter ISO-3166 country code used to scope Shopify Liquid localization (e.g. `US`). |
| `market` | Yes | Eligible shipping market label matched against `shippingScenarios[].market`. |
| `theme` | Yes | Hex color palette (`accentColor`, `accentSoftColor`, `surfaceColor`, `canvasColor`, `inkColor`, `mutedColor`, `borderColor`) and `borderRadiusPx` (`0–32`). |
| `motionPolicy` | Yes | `reducedMotionStrategy`, `maxMicroDurationMs` (`100–450`), `cardAspectRatio` (`W / H`), `enableTouchTilt` (`false` recommended), `marqueeSpeedSec` (`8–90`), `revealStaggerMs` (`0–200`). |
| `modules` | Yes | Configuration blocks for `atcPulse`, `shippingMilestone`, `productCardTilt`, and `trustMarqueeReveal`. Each supports `enabled` (`true` or `false`) and module-specific timing/copy fields. |
| `featuredProducts` | Yes | Array of 1–8 featured products (`sku`, `title`, `subtitle`, `price`, optional `compareAtPrice`, `badge`, `aspectRatio`, `primaryFinish`, `hoverFinish`, `palette`, optional `art`). |
| `trustBadges` | Yes | Array of 2–8 trust and shipping promise items (`icon`, `label`, `detail`). |
| `shippingScenarios` | Yes | Array of cart subtotal test scenarios (`id`, `label`, `market`, `cartSubtotal`, optional `featured`). All monetary math uses exact integer-cent arithmetic (`BigInt`) and caps eligible progress at `100%` (`scaleX(1)`). |

## Four GPU-Composited Storefront Modules

1. **Tactile Add-to-Cart Pulse & Sticky Visibility Cue (`atcPulse`)**:
   - Attaches a lightweight visual pulse class when shoppers interact with elements marked `[data-gmv-motion-atc]` and reveals a sticky readiness cue via `IntersectionObserver` when the primary CTA scrolls out of view.
   - Purely presentational: never intercepts checkout submissions or writes to Shopify cart endpoints.
2. **GPU-Composited Free-Shipping Milestone Progress Bar (`shippingMilestone`)**:
   - Reads `{{ cart.total_price }}` in Shopify Liquid against `section.settings.shipping_threshold` and renders progress using `transform: scaleX(...)` on a fixed-height track so bar updates never trigger layout recalculation (`CLS = 0`).
3. **Aspect-Locked 3D Tilt & Hover Media Swap Product Card (`productCardTilt`)**:
   - Locks every product media frame with an explicit CSS `aspect-ratio` rule and `contain: layout paint`.
   - Swaps primary/secondary media using composited `opacity` and `transform` only, and restricts subtle 3D pointer tilt to `@media (hover: hover) and (pointer: fine)` with `prefers-reduced-motion: no-preference`.
4. **Hardware-Composited Trust & Benefit Marquee + Scroll Reveal (`trustMarqueeReveal`)**:
   - Scrolls trust badges using `translate3d` keyframes and pauses automatically on `:hover` and `:focus-within`.
   - Staggers section card reveals via `IntersectionObserver` using `transform` and `opacity` only, switching immediately to static visibility when reduced motion is preferred.

## Static 0-CLS & Motion Accessibility Auditor

Running `scripts/run.mjs` audits all generated CSS and JavaScript—plus any external stylesheet passed via `--audit-css <path>`—against five deterministic guardrails:

1. **Composited-Only Motion**: Flags layout-thrashing properties (`width`, `height`, `top`, `right`, `bottom`, `left`, `margin`, `padding`, `font-size`, `line-height`, `border-width`, `all`, etc.) inside `@keyframes` or `transition` declarations.
2. **Reduced-Motion Coverage**: Verifies `@media (prefers-reduced-motion: reduce)` exists and disables continuous animations, transforms, and long transitions in every animated stylesheet.
3. **Aspect-Ratio Dimension Lock**: Verifies animated product card media frames declare explicit `aspect-ratio` or fixed dimensions.
4. **Micro-Interaction Duration Guardrail**: Verifies interactive `transition` durations remain `<= 450ms` so feedback feels snappy without blocking taps.
5. **Bundle Byte Budget**: Measures raw UTF-8 CSS, JavaScript (`<= 3,072` bytes), full Liquid size, and gzip-compressed asset payload.

## Installing on a Shopify Online Store 2.0 Draft Theme

1. In Shopify Admin, open **Online Store → Themes**, duplicate your live theme to create a draft copy, and choose **Edit code**.
2. Under **Sections**, create `gmv-storefront-motion.liquid` and paste the generated file.
3. Open **Customize** on the draft theme, add **GMV Storefront Motion Kit** to your home, collection, product, or cart template, confirm the free-shipping threshold matches your Shopify Shipping and Delivery rules, and test both desktop and mobile viewports before publishing.
