import { list, object, text, typed, product } from './input.mjs';
import {
  amount,
  availability,
  condition,
  currency,
  decimal,
  gtinFields,
  https,
  images,
  isoDate,
  returns,
  shipping,
  validCount,
  validGtin,
  validRating,
} from './checks.mjs';

export const pillars = {
  identity: ['Product identity', 20, 'Product'],
  pricing: ['Offers & pricing', 20, 'Offer'],
  returns: ['Return policy', 18, 'MerchantReturnPolicy'],
  shipping: ['Shipping details', 18, 'OfferShippingDetails'],
  reviews: ['Ratings & reviews', 14, 'AggregateRating'],
  hygiene: ['Graph hygiene', 10, 'JSON-LD'],
};
const grade = (score) =>
  score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
const mean = (values) => Number((values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(2));
const context = (value) =>
  list(value).some((v) => ['https://schema.org', 'https://schema.org/'].includes(v?.['@vocab'] ?? v));
const nodeId = (node) => (text(node?.['@id']) ? { '@id': node['@id'] } : {});
const axes = (value) => list(value).length > 0 && list(value).every(text);
const oneOrMany = (values) => (values.length === 1 ? values[0] : values);
const required = (value) => (list(value).length ? list(value) : [{}]);
const scalar = (value) => (text(value) ? value : '');
const moneyEqual = (price, visible) =>
  visible === undefined || (amount(price) && decimal(price) === decimal(visible));

function auditPage(page, defaults, today) {
  const ids = Object.create(null);
  for (const node of page.nodes) if (text(node['@id'])) ids[node['@id']] = node;
  function resolve(node) {
    const id = node?.['@id'];
    return text(id) && ids[id] && !node['@type'] ? ids[id] : node;
  }
  const variants = new Set(
    page.nodes.filter((n) => typed(n, 'ProductGroup')).flatMap((n) => list(n.hasVariant).map(resolve)),
  );
  const roots = page.nodes.filter((n) => product(n) && !variants.has(n));
  // Keep damaged, untyped product markup available for a repair draft.
  const root =
    roots[0] ?? page.nodes.find((n) => !n['@type'] && (n.offers || n.hasVariant || n.sku || n.name)) ?? {};
  const group = typed(root, 'ProductGroup') || !!root.hasVariant || !!page.variants;
  const type = group ? 'ProductGroup' : 'Product';
  const sku = scalar(page.sku) || scalar(root.sku) || scalar(root.productGroupID);
  const errors = [],
    warnings = [],
    antiSpamFlags = [];
  const scores = Object.create(null);
  for (const [key, [, max]] of Object.entries(pillars)) scores[key] = max;
  const lost = new Set();
  let target = sku;
  // A rule costs points once per page, even when several variants fail it.
  function check(pillar, points, ok, code, fix, severity = 'warning', schema = pillars[pillar][2]) {
    if (ok) return;
    if (!lost.has(code)) scores[pillar] -= points;
    lost.add(code);
    const issue = { sku: target, schemaType: schema, code, fix, severity };
    (severity === 'warning' ? warnings : errors).push(issue);
    if (severity === 'spam') antiSpamFlags.push(code);
  }
  const signature = (node) =>
    JSON.stringify([
      node.name,
      node.sku,
      node.gtin,
      node.gtin12,
      node.gtin13,
      node.image,
      node.brand?.name,
      node.description,
      node.mpn,
      node.aggregateRating,
      node.review,
      node.hasVariant,
      list(node.offers)
        .map(resolve)
        .map((o) => [
          decimal(o?.price),
          o?.priceCurrency,
          o?.availability,
          o?.url,
          o?.itemCondition,
          o?.priceValidUntil,
          o?.hasMerchantReturnPolicy,
          o?.shippingDetails,
        ]),
    ]);
  const original = signature(root);
  const duplicateBlocks = roots.slice(1).map((other, i) => ({
    block: i + 2,
    conflicting: signature(other) !== original,
    sku: scalar(other.sku),
    price: resolve(list(other.offers)[0])?.price,
  }));
  const conflict = duplicateBlocks.some((d) => d.conflicting);
  check(
    'hygiene',
    4,
    !duplicateBlocks.length,
    conflict ? 'CONFLICTING_PRODUCT' : 'DUPLICATE_PRODUCT',
    'Compare theme and app markup. Keep a single verified product graph.',
    conflict ? 'error' : 'warning',
  );
  check(
    'hygiene',
    3,
    !page.invalid,
    'INVALID_JSON_LD',
    'Repair the malformed JSON-LD script and recheck the page.',
    'error',
  );
  const insecure = (node) =>
    list(node.image).some((v) => !https(v)) ||
    list(node.offers)
      .map(resolve)
      .some((o) => o?.url != null && !https(o.url));
  check(
    'hygiene',
    3,
    ![...roots, ...variants].some((n) => n && insecure(n)),
    'UNSAFE_URL',
    'Replace insecure or malformed image and offer URLs with verified HTTPS links.',
    'error',
  );

  for (const node of page.nodes) {
    if (typed(node, 'Organization') && (node.aggregateRating || node.review)) {
      check(
        'reviews',
        14,
        false,
        'SELF_SERVING_ORGANIZATION',
        'Separate store testimonials from product review markup.',
        'spam',
        'Organization',
      );
    }
  }
  if (!Object.keys(root).length && !group) {
    check(
      'identity',
      20,
      false,
      'PRODUCT_TYPE',
      'Capture the missing Product or ProductGroup markup.',
      'error',
    );
    for (const key of Object.keys(scores)) scores[key] = 0;
    return {
      report: {
        url: page.url,
        sku,
        name: page.url,
        type: null,
        score: 0,
        grade: grade(0),
        richResultEligibility: { merchantListing: false, productSnippet: false, both: false },
        pillars: scores,
        errors,
        warnings,
        antiSpamFlags,
        duplicateBlocks,
      },
      patch: null,
    };
  }

  const contextOK = context(root['@context']);
  const typeOK = typed(root, type);
  const variantNodes = list(root.hasVariant).map(resolve);
  const groupOK =
    !group ||
    (variantNodes.length > 0 && variantNodes.every((n) => typed(n, 'Product')) && axes(root.variesBy));
  check('identity', 2, contextOK, 'CONTEXT', 'Use the HTTPS Schema.org context.', 'error');
  check(
    'identity',
    2,
    typeOK,
    'PRODUCT_TYPE',
    'Supply a ' + type + ' root with the correct type.',
    'error',
    type,
  );
  if (group) {
    check(
      'identity',
      0,
      variantNodes.length && variantNodes.every((n) => typed(n, 'Product')),
      'HAS_VARIANT',
      'Link each verified Product under hasVariant.',
      'error',
      type,
    );
    check(
      'identity',
      0,
      axes(root.variesBy),
      'VARIES_BY',
      'List actual variant attributes in variesBy.',
      'error',
      type,
    );
    if (!groupOK && typeOK) scores.identity -= 2;
  }
  check('identity', 3, text(root.name), 'NAME', 'Use the visible product name.', 'error');
  check('identity', 2, text(root.description), 'DESCRIPTION', 'Add the visible product description.');
  const brand = resolve(root.brand)?.name;
  check('identity', 2, text(brand), 'BRAND', 'Supply the listed brand name.');

  function reviews(node) {
    let evidence = false;
    for (const rating of list(node.aggregateRating).map(resolve)) {
      const valid = typed(rating, 'AggregateRating') && validRating(rating);
      const count = validCount(rating);
      check(
        'reviews',
        5,
        valid,
        'RATING_RANGE',
        'Verify the aggregate value against the displayed rating scale.',
        'spam',
      );
      check(
        'reviews',
        5,
        count,
        'RATING_COUNT',
        'Use positive whole counts from verified ratings or omit the aggregate.',
        'spam',
      );
      evidence ||= valid && count;
    }
    for (const review of list(node.review).map(resolve)) {
      const authors = list(review?.author).map(resolve);
      const author = authors.length && authors.every((a) => text(a) || text(a?.name));
      const rating = resolve(review?.reviewRating);
      const valid = typed(review, 'Review') && typed(rating, 'Rating') && validRating(rating);
      check(
        'reviews',
        2,
        author,
        'REVIEW_AUTHOR',
        'Verify the displayed author or omit the review.',
        'spam',
        'Review',
      );
      check(
        'reviews',
        2,
        valid,
        'REVIEW_RATING',
        'Verify the individual review and rating scale.',
        'spam',
        'Review',
      );
      evidence ||= author && valid;
    }
    return evidence;
  }
  const rootReviews = reviews(root);
  for (const other of roots.slice(1)) reviews(other);
  const validUntil = (v) => isoDate(v) && v >= today;
  let merchant = true,
    snippet = true;
  function offerDraft(offer, visible, multiple) {
    const o = offer ?? {};
    const exact = moneyEqual(o.price, visible);
    const goodPrice = amount(o.price) && Number(o.price) > 0;
    const validOffer =
      typed(o, 'Offer') && goodPrice && exact && (o.priceValidUntil == null || validUntil(o.priceValidUntil));
    merchant &&= validOffer && currency(o.priceCurrency) && availability(o.availability);
    check('pricing', 2, typed(o, 'Offer'), 'OFFER_TYPE', 'Provide a typed Offer for this item.', 'error');
    check('pricing', 4, goodPrice, 'PRICE', 'Supply the exact positive selling price.', 'error');
    check(
      'pricing',
      3,
      currency(o.priceCurrency),
      'CURRENCY',
      'Use the three-letter ISO 4217 selling currency.',
      'error',
    );
    check(
      'pricing',
      3,
      availability(o.availability),
      'AVAILABILITY',
      'Use the matching Schema.org availability URL.',
      'error',
    );
    check(
      'pricing',
      2,
      validUntil(o.priceValidUntil),
      'VALID_UNTIL',
      'Verify the actual offer end date (YYYY-MM-DD).',
      o.priceValidUntil == null ? 'warning' : 'error',
    );
    check('pricing', 2, https(o.url), 'OFFER_URL', 'Use the HTTPS URL for this item.');
    check(
      'pricing',
      1,
      condition(o.itemCondition),
      'CONDITION',
      'Confirm the actual Schema.org item condition.',
    );
    check(
      'pricing',
      3,
      exact,
      'PRICE_MISMATCH',
      'Reconcile the offer with the visible price for this variant and market.',
      'error',
    );
    const policies = required(o.hasMerchantReturnPolicy)
      .map(resolve)
      .map((p) => returns(p, defaults.hasMerchantReturnPolicy ?? {}, check));
    const rates = required(o.shippingDetails)
      .map(resolve)
      .map((s) => shipping(s, defaults.shippingDetails ?? {}, check, o.priceCurrency, resolve));
    // A single displayed price cannot identify which of several offers to fix.
    const price = multiple && !exact ? undefined : (visible ?? o.price);
    return {
      validOffer,
      patch: {
        '@type': 'Offer',
        ...nodeId(o),
        price: amount(price) && Number(price) > 0 ? price : 'TODO_REPLACE_PRICE',
        priceCurrency: currency(o.priceCurrency) ? o.priceCurrency : 'TODO_REPLACE_CURRENCY',
        availability: availability(o.availability) ? o.availability : 'TODO_REPLACE_AVAILABILITY',
        priceValidUntil: validUntil(o.priceValidUntil) ? o.priceValidUntil : 'TODO_REPLACE_VALID_UNTIL',
        url: https(o.url) ? o.url : !group && https(page.url) ? page.url : 'TODO_REPLACE_OFFER_URL',
        itemCondition: condition(o.itemCondition) ? o.itemCondition : 'TODO_REPLACE_CONDITION',
        hasMerchantReturnPolicy: oneOrMany(policies),
        shippingDetails: oneOrMany(rates),
      },
    };
  }

  const shared = {
    '@context': 'https://schema.org',
    '@type': type,
    ...nodeId(root),
    name: scalar(root.name) || 'TODO_REPLACE_NAME',
  };
  if (text(root.description)) shared.description = root.description;
  if (text(brand)) shared.brand = { '@type': 'Brand', name: brand };
  if (images(root.image)) shared.image = root.image;
  const items = group ? required(variantNodes.length ? variantNodes : page.variants).map(resolve) : [root];
  const drafts = items.map((item, index) => {
    const n = item ?? {};
    target = scalar(n.sku) || (group ? 'Variant ' + (index + 1) : sku);
    const label = group ? scalar(n.name) : shared.name;
    if (group) check('identity', 3, label, 'VARIANT_NAME', 'Supply a distinct variant name.', 'error');
    const image = n.image ?? root.image;
    check('identity', 3, images(image), 'IMAGE', 'Use an array of verified HTTPS product images.', 'error');
    check('identity', 3, text(n.sku), 'SKU', 'Add the exact catalog SKU.');
    const fields = gtinFields.filter((k) => n[k] !== undefined);
    const idsOK = (fields.length || text(n.mpn)) && fields.every((k) => validGtin(n[k], k));
    check(
      'identity',
      3,
      idsOK,
      'IDENTIFIER',
      'Check the GS1 length and check digit or provide a verified MPN.',
    );
    const evidence = group ? reviews(n) || rootReviews : rootReviews;
    // Only attach a page-level variant price when its SKU identifies that variant.
    const selected = items.length === 1 || (text(page.sku) && n.sku === page.sku);
    const visible = group
      ? (n.visiblePrice ?? (selected ? page.visiblePrice : undefined))
      : page.visiblePrice;
    const offers = required(n.offers)
      .map(resolve)
      .map((o, i, all) => offerDraft(o, visible, all.length > 1));
    merchant &&= !!label && images(image);
    snippet &&= !!label && (evidence || offers.some((o) => o.validOffer));
    const draft = {
      '@type': 'Product',
      ...nodeId(n),
      name: label || 'TODO_REPLACE_VARIANT_NAME',
      sku: scalar(n.sku) || (!group && sku) || 'TODO_REPLACE_SKU',
      image: list(image).some(https) ? list(image).filter(https) : ['TODO_REPLACE_IMAGE_URL'],
      offers: oneOrMany(offers.map((o) => o.patch)),
    };
    for (const field of fields) if (validGtin(n[field], field)) draft[field] = n[field];
    if (text(n.mpn)) draft.mpn = n.mpn;
    if (group) {
      for (const key of ['size', 'color', 'material', 'pattern', 'description'])
        if (text(n[key])) draft[key] = n[key];
    }
    if (!idsOK && !text(n.mpn)) draft.gtin = 'TODO_REPLACE_GTIN_OR_USE_MPN';
    return draft;
  });
  const patch = group
    ? {
        ...shared,
        variesBy: axes(root.variesBy) ? root.variesBy : ['TODO_REPLACE_VARIANT_AXIS'],
        hasVariant: drafts,
      }
    : { ...shared, ...drafts[0] };
  if (group && text(root.productGroupID)) patch.productGroupID = root.productGroupID;
  const trusted = !!(
    contextOK &&
    typeOK &&
    groupOK &&
    text(root.name) &&
    !conflict &&
    !page.invalid &&
    !antiSpamFlags.length
  );
  const eligibility = { merchantListing: trusted && merchant, productSnippet: trusted && snippet };
  eligibility.both = eligibility.merchantListing && eligibility.productSnippet;
  for (const key of Object.keys(scores)) scores[key] = Math.max(0, scores[key]);
  const score = Object.values(scores).reduce((sum, n) => sum + n, 0);
  const report = {
    url: page.url,
    sku,
    name: scalar(root.name) || page.url,
    type,
    score,
    grade: grade(score),
    richResultEligibility: eligibility,
    pillars: scores,
    errors,
    warnings,
    antiSpamFlags,
    duplicateBlocks,
  };
  return { report, patch: score < 100 ? patch : null };
}

export function audit(input, today = new Date().toISOString().slice(0, 10)) {
  const pages = [],
    patches = [];
  for (const page of input.pages) {
    const { report, patch } = auditPage(page, input.defaults, today);
    pages.push(report);
    if (patch) patches.push({ url: page.url, requiresReview: true, patch });
  }
  const count = (key) => pages.filter((p) => p.richResultEligibility[key]).length;
  const score = mean(pages.map((p) => p.score));
  const summary = {
    store: input.store,
    totalPages: pages.length,
    score,
    grade: grade(score),
    complete: pages.filter((p) => p.score === 100).length,
    duplicatePages: pages.filter((p) => p.duplicateBlocks.length).length,
    antiSpamPages: pages.filter((p) => p.antiSpamFlags.length).length,
    patchCount: patches.length,
  };
  const richResultEligibility = {
    merchantListing: count('merchantListing'),
    productSnippet: count('productSnippet'),
    both: count('both'),
    rate: Number(((100 * count('both')) / pages.length).toFixed(2)),
  };
  const pillarAverages = Object.create(null);
  for (const key of Object.keys(pillars)) pillarAverages[key] = mean(pages.map((p) => p.pillars[key]));
  return { report: { asOf: today, summary, richResultEligibility, pillarAverages, pages }, patches };
}
