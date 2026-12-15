import { extractHtml } from './html-signals.mjs';
import { dollars, experimentCapacity, hundredths, jsonInteger, modeledGmv } from './experiment-math.mjs';

// Each rule defines evidence, points, a proposed change, a guardrail, and ICE inputs.
const PILLARS = [
  ['value-price', 'Value & price clarity', [
    ['outcome-headline', 'Outcome-driven headline', 4, 'Lead with the customer outcome', 'Replace the product-only headline with one specific customer outcome.', 'Add-to-basket rate', [8, 7, 8]],
    ['price-clarity', 'Clear price and applicable unit or comparison price', 4, 'Clarify the price at a glance', 'Show the payable price, pack size or price per unit, and the basis for any comparison price.', 'Average order value', [7, 8, 8]],
    ['above-fold-variants', 'Variant selection above the fold', 3, 'Move variant selection into view', 'Put the variant selector beside the price and primary purchase button on the first mobile screen.', 'Variant selection errors', [7, 7, 7]],
    ['primary-cta', 'Clear primary purchase label', 4, 'Make the buy button explicit', 'Use a plain purchase label that states what happens after the tap.', 'Checkout completion rate', [8, 8, 9]],
    ['uncluttered', 'Uncluttered first screen', 3, 'Remove competing prompts', 'Keep the first screen focused on the product outcome, price, variants and purchase button.', 'Revenue per visitor', [6, 7, 8]],
  ]],
  ['buy-box', 'Buy-box & mobile ease', [
    ['sticky-mobile-cta', 'Sticky mobile purchase button', 5, 'Add a sticky mobile buy bar', 'Keep the price and buy button within reach after shoppers scroll past the main offer.', 'Mobile checkout completion rate', [9, 8, 8], [150, 350]],
    ['variant-stock', 'Variant-level stock information', 2, 'Show stock by variant', 'Surface availability beside each option before shoppers reach checkout.', 'Out-of-stock selection rate', [7, 7, 7]],
    ['selection-help', 'Size, fit or product-use guidance', 2, 'Put selection help by the options', 'Answer the main size, fit or routine question beside the variant selector.', 'Return rate', [7, 8, 8]],
    ['express-checkout', 'Recognizable express checkout options', 2, 'Clarify express checkout options', 'Show the supported express checkout methods near the buy box without shrinking the primary button.', 'Payment error rate', [6, 6, 7]],
    ['tap-target-px', 'Purchase controls at least 44 px', 3, 'Enlarge purchase controls', 'Give variant controls and the buy button a touch area of at least 44 by 44 pixels.', 'Mobile interaction errors', [7, 8, 7], null, ['minimum', 44]],
    ['required-steps', 'At most two required buy-box steps', 2, 'Shorten the buy-box form', 'Remove optional choices from the purchase path and leave the essential selections visible.', 'Checkout completion rate', [7, 7, 6], null, ['maximum', 2]],
  ]],
  ['social-proof', 'Reviews & social proof', [
    ['verified-review-count', 'Visible count of verified reviews', 4, 'Show a verified review count', 'Place the verified buyer count beside the product rating.', 'Review engagement rate', [7, 7, 8], null, ['minimum', 1]],
    ['star-distribution', 'Star-rating breakdown', 3, 'Show the full review distribution', 'Show the count at each star rating above the review list.', 'Review engagement rate', [5, 7, 8]],
    ['review-media', 'Photo or video reviews', 4, 'Surface customer photos and videos', 'Show customer media beside the most relevant reviews.', 'Page speed', [7, 7, 6]],
    ['review-filters', 'Search or filters by relevant customer attributes', 4, 'Add review filters that answer buying questions', 'Let shoppers find reviews by the attributes that affect their decision, such as skin type or fit.', 'Review engagement rate', [6, 8, 6]],
  ]],
  ['trust-shipping', 'Shipping, returns & buying questions', [
    ['delivery-near-cta', 'Delivery estimate or order cutoff near the buy button', 5, 'Show delivery timing at the buy box', 'Answer when orders ship and arrive directly under the purchase button.', 'Shipping-related support contacts', [9, 9, 7], [125, 300]],
    ['returns-near-cta', 'Return or warranty terms near the buy box', 4, 'Put the return promise by the buy button', 'Bring the returns window or warranty terms into the purchase area in one short line.', 'Return rate', [7, 8, 9], [100, 250]],
    ['shipping-threshold', 'Transparent shipping threshold', 3, 'Make shipping costs easy to find', 'State the shipping charge and any free-shipping threshold where shoppers judge the total price.', 'Average order value', [7, 8, 8]],
    ['buy-box-faq', 'Concise FAQ for common buying objections', 3, 'Answer common buying questions near the offer', 'Put short answers to common questions, such as sizing or routine, within reach of the buy box.', 'Product-related support contacts', [7, 8, 7]],
  ]],
  ['merchandising', 'Gallery & scannable benefits', [
    ['gallery-hero', 'Clear hero image', 2, 'Lead with a clear product image', 'Make the first gallery image a clean view of the product and pack size.', 'Largest Contentful Paint', [7, 7, 7]],
    ['gallery-lifestyle', 'Lifestyle or use-case image', 2, 'Show the product in use', 'Add a lifestyle image that shows the intended use and context.', 'Largest Contentful Paint', [6, 7, 7]],
    ['gallery-scale', 'Scale or in-hand reference', 2, 'Show size in context', 'Include an in-hand or scale reference shoppers can understand at a glance.', 'Return rate', [6, 7, 7]],
    ['gallery-detail', 'Ingredient or specifications graphic', 2, 'Make specifications visual', 'Add a clear ingredient or specifications graphic to the gallery.', 'Largest Contentful Paint', [5, 7, 6]],
    ['gallery-video', 'Product video', 2, 'Show the product in motion', 'Add a short click-to-play demonstration with a lightweight poster image.', 'Largest Contentful Paint', [5, 6, 5]],
    ['benefit-bullets', 'Three to five scannable outcome bullets', 4, 'Turn benefits into short bullets', 'Replace dense benefit copy with three to five concise, specific outcomes.', 'Add-to-basket rate', [7, 8, 8], null, ['range', 3, 5]],
  ]],
  ['order-value', 'Bundles, subscriptions & order value', [
    ['tiered-bundle', 'Quantity tiers or bundle savings', 5, 'Test a clearly priced two-pack', 'Show one optional two-pack with the per-unit savings alongside the single item.', 'Average order value and gross margin per order', [8, 8, 7], [75, 200]],
    ['subscription-terms', 'Subscription savings, cadence and easy cancellation', 4, 'Make subscription terms clear', 'Display the saving, renewal frequency, and how to cancel alongside the one-time price.', 'Subscription cancellation rate', [6, 7, 7]],
    ['complementary-cross-sell', 'Complementary offer secondary to the buy button', 3, 'Keep cross-sells secondary', 'Keep one relevant complement below the main offer while preserving the primary purchase path.', 'Average order value', [5, 6, 7]],
  ]],
  ['page-speed', 'Page speed & outside scripts', [
    ['lcp-seconds', 'Largest Contentful Paint at most 2.5 seconds', 3, 'Get the main product image on screen faster', 'Reduce hero image weight and verify the time to render the largest visible element on mobile.', 'Largest Contentful Paint', [8, 7, 7], null, ['maximum', 2.5]],
    ['cls', 'Cumulative Layout Shift at most 0.10', 2, 'Keep the product page from shifting', 'Reserve space for media, reviews and promotional blocks before they load.', 'Cumulative Layout Shift', [6, 8, 7], null, ['maximum', 0.10]],
    ['third-party-scripts', 'At most 12 third-party scripts', 2, 'Reduce third-party script load', 'Identify the least useful outside scripts and test delaying or removing one at a time.', 'Required tracking and checkout events', [7, 7, 6], null, ['maximum', 12]],
    ['hero-preload', 'Hero image preloaded', 2, 'Preload the hero image', 'Prioritize the first product image on the initial page load.', 'Largest Contentful Paint', [6, 7, 8]],
    ['gallery-lazy', 'Below-fold gallery images loaded on demand', 1, 'Defer below-fold gallery images', 'Load secondary images as shoppers approach them and keep the first product image eager.', 'Largest Contentful Paint', [5, 7, 8]],
  ]],
];

const rules = new Map(PILLARS.flatMap(([, , checks]) => checks.map(check => [check[0], check])));
const dictionary = () => Object.create(null);

function object(value, label) {
  if (value === undefined) return dictionary();
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return Object.assign(dictionary(), value);
}

function text(value, label, limit) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim() || value.length > limit) {
    throw new Error(`${label} must be nonempty text of at most ${limit} characters.`);
  }
  return value;
}

function count(value, label) {
  if (value == null) return null;
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a nonnegative safe integer.`);
  return value;
}

function signalStatus(value, measurement, id) {
  if (value === undefined || value === null) return 'unknown';
  if (!measurement) {
    if (typeof value !== 'boolean') throw new Error(`${id} must be true, false or null.`);
    return value ? 'pass' : 'gap';
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`${id} must be a nonnegative number.`);
  if (['verified-review-count', 'required-steps', 'third-party-scripts', 'benefit-bullets'].includes(id)) count(value, id);
  const [mode, bound, upper] = measurement;
  const passes = mode === 'maximum' ? value <= bound : value >= bound && (upper === undefined || value <= upper);
  return passes ? 'pass' : 'gap';
}

function readEvidence(records, inferred) {
  const evidence = dictionary();
  if (records !== undefined && !Array.isArray(records)) throw new Error('signals must be an array.');
  for (const raw of records ?? []) {
    const { id, value, hypothesis } = object(raw, 'Each signal');
    if (!rules.has(id) || !Object.hasOwn(raw ?? {}, 'value')) throw new Error('Each signal needs a known id and a value.');
    if (Object.hasOwn(evidence, id)) throw new Error(`Duplicate signal: ${id}`);
    evidence[id] = { value, hypothesis: text(hypothesis, `${id} hypothesis`, 500), source: 'structured' };
  }
  for (const [id, value] of Object.entries(inferred)) {
    if (rules.has(id)) evidence[id] ??= { value, source: 'html' };
  }
  return evidence;
}

function funnel(analytics, sessions, rate, aov) {
  const add = count(analytics.addToCartSessions, 'addToCartSessions');
  const checkout = count(analytics.checkoutSessions, 'checkoutSessions');
  if ((sessions !== null && (add > sessions || checkout > sessions)) || (add !== null && checkout > add)) {
    throw new Error('Funnel session counts must be nested: product page → basket → checkout.');
  }
  const stagePct = value => sessions > 0 && value !== null ? Number((BigInt(value) * 10_000n + BigInt(sessions) / 2n) / BigInt(sessions)) / 100 : null;
  return {
    monthlyPdpSessions: sessions,
    addToCartSessions: add,
    addToCartRatePct: stagePct(add),
    checkoutSessions: checkout,
    checkoutRatePct: stagePct(checkout),
    conversionRatePct: rate === null ? null : Number(rate) / 100,
    averageOrderValueCents: aov === null ? null : jsonInteger(aov),
    monthlyBaselineGmvCents: modeledGmv(sessions, rate, aov),
  };
}

export function audit(input, inputMode) {
  const snapshot = object(input, 'Snapshot');
  const analytics = object(snapshot.analytics, 'analytics');
  const suppliedProduct = object(snapshot.product, 'product');
  const html = snapshot.html === undefined ? null : snapshot.html;
  if (html !== null && (typeof html !== 'string' || !html.trim())) throw new Error('html must contain a saved product page.');
  const extracted = html ? extractHtml(html) : { product: dictionary(), signals: dictionary() };
  const evidence = readEvidence(snapshot.signals, extracted.signals);
  const sessions = count(analytics.monthlySessions, 'monthlySessions');
  const rate = hundredths(analytics.conversionRatePct, 'conversionRatePct');
  if (rate > 10_000n) throw new Error('conversionRatePct must be at most 100.');
  const aov = hundredths(analytics.aovUsd, 'aovUsd');
  const capacity = experimentCapacity(sessions, rate);
  const experiments = [];

  const pillarScores = PILLARS.map(([id, label, checks]) => {
    const signals = checks.map(([signalId, signalLabel, points, title, suggestion, guardrail, ice, lifts, measurement]) => {
      const { value, source, hypothesis } = evidence[signalId] ?? {};
      const status = signalStatus(value, measurement, signalId);
      if (status === 'gap') {
        const [impact, confidence, ease] = ice;
        const [low, base] = lifts ?? [50, 150];
        experiments.push({
          hypothesisId: signalId, title, pillar: label, hypothesis: hypothesis ?? suggestion,
          primaryMetric: 'PDP purchase conversion rate', guardrailMetric: guardrail,
          impact, confidence, ease, iceScore: impact * confidence * ease / 10,
          estimatedRuntimeDays: capacity.estimatedRuntimeDays, recommendedMethod: capacity.recommendedMethod,
          modeledMonthlyGmv: {
            lowRelativeLiftPct: low / 100, baseRelativeLiftPct: base / 100,
            lowCents: modeledGmv(sessions, rate, aov, low), baseCents: modeledGmv(sessions, rate, aov, base),
          },
          pointsAtRisk: points,
        });
      }
      return { id: signalId, label: signalLabel, status, source: source ?? null, value: value ?? null, maxPoints: points, earnedPoints: status === 'pass' ? points : 0 };
    });
    const maxPoints = signals.reduce((total, signal) => total + signal.maxPoints, 0);
    const earnedPoints = signals.reduce((total, signal) => total + signal.earnedPoints, 0);
    const unassessedPoints = signals.reduce((total, signal) => total + (signal.status === 'unknown' ? signal.maxPoints : 0), 0);
    return { id, label, earnedPoints, maxPoints, unassessedPoints, signals };
  });
  const overallScore = pillarScores.reduce((total, pillar) => total + pillar.earnedPoints, 0);
  const unassessedPoints = pillarScores.reduce((total, pillar) => total + pillar.unassessedPoints, 0);
  const scoreBand = [[90, 'A', 'Strong'], [80, 'B', 'Well optimized'], [70, 'C', 'Room to improve'], [60, 'D', 'Needs attention'], [0, 'F', 'High friction']]
    .find(([minimum]) => overallScore >= minimum);
  const abTestRoadmap = experiments
    .sort((left, right) => right.iceScore - left.iceScore || right.pointsAtRisk - left.pointsAtRisk || left.hypothesisId.localeCompare(right.hypothesisId, 'en-US'))
    .map((test, index) => ({ rank: index + 1, ...test }));
  const productText = key => text(suppliedProduct[key], `product.${key}`, 240) ?? extracted.product[key];
  const price = hundredths(suppliedProduct.priceUsd ?? extracted.product.priceUsd, 'priceUsd');
  return {
    inputMode: html && inputMode === 'json' ? 'json+html' : inputMode,
    product: {
      name: productText('name') ?? 'Product page snapshot', headline: productText('headline') ?? null,
      ctaLabel: productText('ctaLabel') ?? null, priceUsd: price === null ? null : dollars(price),
      priceCents: price === null ? null : jsonInteger(price),
    },
    overallScore,
    grade: unassessedPoints ? null : scoreBand[1],
    conversionTier: unassessedPoints ? 'Incomplete evidence' : scoreBand[2],
    assessedPoints: 100 - unassessedPoints,
    pillarScores,
    funnelMetrics: funnel(analytics, sessions, rate, aov),
    experimentCapacity: capacity,
    criticalLeaks: abTestRoadmap.filter(test => test.pointsAtRisk >= 4 || test.hypothesisId === 'lcp-seconds').slice(0, 5)
      .map(({ hypothesisId, title, pointsAtRisk }) => ({ hypothesisId, title, pointsAtRisk })),
    abTestRoadmap,
    quickWins: abTestRoadmap.filter(test => test.ease >= 8).slice(0, 5)
      .map(({ hypothesisId, title, hypothesis }) => ({ hypothesisId, title, action: hypothesis })),
    modelingNote: 'Modeled estimates use the current PDP traffic, purchase rate and order value. Scenarios apply to individual tests. Results vary and should not be added together.',
  };
}
