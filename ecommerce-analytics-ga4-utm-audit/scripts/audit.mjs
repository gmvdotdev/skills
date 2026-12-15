export const weights = { funnel: 28, transactions: 22, utm: 20, consent: 16, tags: 14 };
const steps = ['view_item', 'add_to_cart', 'begin_checkout', 'purchase'];
const signals = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = value => typeof value === 'string' && value.trim() !== '';
const absolute = n => n < 0n ? -n : n;
const exact = n => absolute(n) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : String(n);
const bps = (part, total) => total ? exact((part * 10000n + total / 2n) / total) : null;

function cents(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (typeof value === 'number' && Math.abs(value) > 1e12) return null;
  const match = /^(\d{1,24})(?:\.(\d{1,2}))?$/.exec(String(value));
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0')) : null;
}

function validate(data) {
  if (!record(data) || !Intl.supportedValuesOf('currency').includes(data.currency)) {
    throw new Error('Supply one uppercase ISO 4217 store currency.');
  }
  if (!['merchandise', 'order_total', undefined].includes(data.valueBasis)) {
    throw new Error('Expected merchandise or order_total as valueBasis.');
  }
  for (const key of ['events', 'orders', 'campaigns', 'sessions']) {
    if (!Array.isArray(data[key]) || data[key].length > 10000 || !data[key].every(record)) {
      throw new Error(`Expected ${key} to be an array of up to 10,000 objects.`);
    }
  }
  if (![data.storeDomain, data.checkoutDomain].every(host => nonempty(host) && /^[a-z0-9.-]+$/i.test(host))) {
    throw new Error('Supply storeDomain and checkoutDomain.');
  }
}

function sensitive(value) {
  return /@|%40|(?:^|[?&])(?:e[-_]?mail|phone|tel|mobile)=|\+\d[\d ().-]{7,}\d/i.test(value);
}

// Inspect nested fields without copying values or query strings into findings.
function hasPersonalData(event) {
  const pending = [event];
  while (pending.length) {
    for (const [key, value] of Object.entries(pending.pop())) {
      if (/(?:email|phone|telephone|mobile|firstname|lastname|fullname|streetaddress)/i.test(key.replace(/[_-]/g, ''))) return true;
      if (typeof value === 'string' && sensitive(value)) return true;
      if (value && typeof value === 'object') pending.push(value);
    }
  }
  return false;
}

function inspectItems(items, currency) {
  if (!Array.isArray(items) || !items.length) return { complete: false, foreign: false, sum: null };
  let sum = 0n, complete = true, foreign = false;
  for (const item of items) {
    if (!nonempty(item?.item_id) || !nonempty(item?.item_name)) complete = false;
    if (item?.currency !== undefined && item.currency !== currency) foreign = true;
    const price = cents(item?.price);
    if (price === null || !Number.isSafeInteger(item?.quantity) || item.quantity <= 0) sum = null;
    else if (sum !== null) sum += price * BigInt(item.quantity);
  }
  return { complete: complete && sum !== null, foreign, sum };
}

function reconcile(data, add) {
  const orderBook = Object.create(null);
  const purchases = Object.create(null);
  const funnelCounts = Object.create(null);
  for (const step of steps) funnelCounts[step] = 0;
  const purchaseChecks = [];
  const duplicateTransactions = [];
  let store = 0n, raw = 0n, repeats = 0n, inferred = 0, excluded = 0;
  for (const [i, order] of data.orders.entries()) {
    const amount = cents(order.revenue);
    if (!nonempty(order.transaction_id) || !amount || order.currency !== data.currency ||
        Object.hasOwn(orderBook, order.transaction_id.trim())) {
      throw new Error(`Order ${i + 1} needs a unique ID, positive revenue and the store currency.`);
    }
    orderBook[order.transaction_id.trim()] = amount;
    store += amount;
  }

  for (const [index, entry] of data.events.entries()) {
    const scope = `Event ${index + 1}`;
    if (hasPersonalData(entry)) add('consent', 'P0', 'DATALAYER_PII', scope, 6,
      'Possible personal data in the dataLayer', 'Remove personal fields before the event fires.', 'Privacy exposure');
    if (!steps.includes(entry.event)) continue;
    funnelCounts[entry.event]++;
    const purchase = entry.event === 'purchase';
    const e = record(entry.ecommerce) ? entry.ecommerce : {};
    const id = nonempty(e.transaction_id) ? e.transaction_id.trim() : '';
    const label = id && !sensitive(id) ? e.transaction_id : scope;
    const value = cents(e.value);
    const missing = e.currency == null || (typeof e.currency === 'string' && !e.currency.trim());
    const items = inspectItems(e.items, data.currency);
    const foreign = (!missing && e.currency !== data.currency) || items.foreign;
    if (missing) add('funnel', 'P1', 'MISSING_CURRENCY', label, 4,
      'Currency missing', 'Send the store currency with the event value.', 'Unreliable revenue');
    if (foreign) add('funnel', 'P0', 'CURRENCY_MISMATCH', label, 5,
      'Currency differs from store', 'Split captures by currency and use uppercase ISO codes.', 'Excluded from totals');
    if (!items.complete) add('funnel', 'P1', 'INVALID_ITEMS', label, 4,
      'Incomplete item data', 'Include item_id, item_name, price and a positive whole quantity on each item.', 'Unverified item sales');
    const tax = cents(e.tax === undefined ? 0 : e.tax);
    const shipping = cents(e.shipping === undefined ? 0 : e.shipping);
    const gross = items.sum !== null && tax !== null && shipping !== null ? items.sum + tax + shipping : null;
    const expected = data.valueBasis === 'order_total' ? gross : items.sum;
    if (tax === null || shipping === null) add('funnel', 'P1', 'INVALID_CHARGES', label, 3,
      'Invalid tax or shipping', 'Supply nonnegative amounts with up to two decimals.', 'Unverified order total');
    if (!value) add(purchase ? 'transactions' : 'funnel', 'P0', 'INVALID_VALUE', label, 5,
      'Missing, invalid or nonpositive value', 'Send a positive value in major currency units.', 'Unusable event value');
    else if (expected !== null && expected !== value) add('funnel', 'P1', 'ITEM_VALUE_MISMATCH', label, 4,
      'Value differs from the item calculation', 'Check unit prices, discounts, quantities and the selected tax and shipping basis.', 'Incorrect basket value');
    if (!purchase) continue;
    const counted = !foreign && Boolean(value);
    if (counted) {
      raw += value;
      if (missing) inferred++;
    } else excluded++;
    purchaseChecks.push({
      event: index + 1, transactionId: id ? label : null, counted,
      valueCents: value === null ? null : exact(value),
      itemSumCents: items.sum === null ? null : exact(items.sum),
      withTaxAndShippingCents: gross === null ? null : exact(gross),
      itemDifferenceCents: value !== null && expected !== null ? exact(value - expected) : null,
    });
    if (!id) {
      add('transactions', 'P0', 'MISSING_TRANSACTION_ID', scope, 6,
        'Purchase has no transaction ID', 'Send the stable order ID on purchase.', 'Cannot deduplicate');
      continue;
    }
    const group = purchases[id] ??= { label, fires: 0, first: null, extra: 0n };
    group.fires++;
    if (counted) {
      if (group.first === null) group.first = value;
      else group.extra += value;
    }
  }

  for (const step of steps) {
    if (!funnelCounts[step]) add('funnel', 'P1', 'MISSING_STEP', step, 7,
      'Funnel step absent', 'Verify this event in a complete shopping journey.', 'Incomplete funnel');
  }
  for (const [id, group] of Object.entries(purchases)) {
    if (group.fires > 1) {
      repeats += group.extra;
      duplicateTransactions.push({ transactionId: group.label, fires: group.fires, extraRevenueCents: exact(group.extra) });
      add('transactions', 'P0', 'DUPLICATE_TRANSACTION', group.label, 7,
        'Purchase fired more than once', 'Keep one purchase trigger and reuse the order ID on retries.', 'Overstated revenue');
    }
    if (store && orderBook[id] === undefined) add('transactions', 'P1', 'UNMATCHED_PURCHASE', group.label, 3,
      'No matching store order', 'Check the reporting window and ID mapping.', 'Unverified revenue');
    else if (group.first !== null && orderBook[id] !== undefined && orderBook[id] !== group.first) {
      add('transactions', 'P1', 'ORDER_VALUE_MISMATCH', group.label, 3,
        'Purchase and order values differ', 'Compare the same order after discounts on the same tax basis.', 'Misstated revenue');
    }
  }
  for (const [i, order] of data.orders.entries()) {
    const id = order.transaction_id.trim();
    if (!purchases[id]) add('transactions', 'P1', 'MISSING_PURCHASE', sensitive(id) ? `Order ${i + 1}` : id, 3,
      'Order has no purchase event', 'Check checkout completion and capture dates.', 'Missing revenue');
  }

  const gap = raw - store;
  // Compare before rounding so a one-cent threshold crossing still counts.
  const variance = !store ? 'unavailable' : absolute(gap) * 100n > store * 12n ? 'critical'
    : absolute(gap) * 100n > store * 5n ? 'warning' : 'within tolerance';
  if (!store) add('transactions', 'P1', 'NO_ORDERS', 'Store', 6,
    'No order reference', 'Supply paid orders for the same window.', 'Unknown variance');
  if (variance === 'warning' || variance === 'critical') {
    const critical = variance === 'critical';
    add('transactions', critical ? 'P0' : 'P1', 'REVENUE_VARIANCE', 'GA4 vs store', critical ? 8 : 4,
      `Revenue gap exceeds ${critical ? 12 : 5}%`, 'Match purchase IDs to orders and recheck after removing repeats.', 'Unreliable return on ad spend');
  }
  return {
    funnelCounts, purchaseChecks, duplicateTransactions,
    revenueReconciliation: {
      currency: data.currency, valueBasis: data.valueBasis ?? 'merchandise',
      storeRevenueCents: exact(store), ga4RevenueCents: exact(raw), differenceCents: exact(gap),
      duplicateRevenueCents: exact(repeats), deduplicatedRevenueCents: exact(raw - repeats),
      deduplicatedDifferenceCents: exact(gap - repeats), ga4DiscrepancyBps: bps(absolute(gap), store),
      variance, inferredCurrencyPurchases: inferred, excludedPurchases: excluded,
    },
  };
}

function attribution(data, add) {
  const domains = [data.storeDomain, data.checkoutDomain].map(s => s.toLowerCase());
  const own = host => domains.some(domain => host === domain || host.endsWith('.' + domain));
  const flag = (...args) => add('utm', ...args);
  if (!data.campaigns.length) flag('P1', 'NO_CAMPAIGNS', 'Campaigns', 4,
    'No campaign links captured', 'Include external campaign links and on-site promotions.', 'Unknown link coverage');
  for (const [i, campaign] of data.campaigns.entries()) {
    const scope = `Link ${i + 1}`;
    let link;
    try {
      if (!nonempty(campaign.url)) throw new Error();
      link = new URL(campaign.url);
      if (!['https:', 'http:'].includes(link.protocol)) throw new Error();
    } catch {
      flag('P1', 'INVALID_URL', scope, 2, 'Invalid link', 'Use a complete web address.', 'Unknown source');
      continue;
    }
    const params = [...link.searchParams];
    const tags = params.filter(([key]) => /^utm_/i.test(key));
    if (params.some(([key, value]) => /e[-_]?mail|phone|mobile|^tel$/i.test(key) ||
        sensitive(key) || sensitive(value) || /^\d{3}[-. ]\d{3}[-. ]\d{4}$/.test(value))) {
      flag('P0', 'URL_PII', scope, 5, 'Personal data in a URL', 'Remove personal fields from the query string.', 'Privacy exposure');
    }
    if (campaign.internal === true && tags.length) flag('P1', 'INTERNAL_UTM', scope, 4,
      'Internal link overwrites acquisition', 'Remove internal UTMs and use a promotion event instead.', 'Lost acquisition source');
    if (campaign.internal !== true) {
      for (const key of ['utm_source', 'utm_medium']) {
        if (!nonempty(link.searchParams.get(key))) flag('P1', 'MISSING_' + key.toUpperCase(), scope, 2,
          `Missing ${key}`, `Set ${key} on incoming campaign links.`, 'Unassigned sessions');
      }
    }
    if (tags.some(([key, value]) => /[A-Z]/.test(key + value))) flag('P2', 'UTM_CASE', scope, 2,
      'Mixed-case campaign tags', 'Use lowercase UTM names and values across channels.', 'Split campaign reports');
  }

  let total = 0n, direct = 0n, unset = 0n, self = 0n;
  const variants = Object.create(null);
  let splitCase = false;
  for (const row of data.sessions) {
    if (!Number.isSafeInteger(row.count) || row.count < 0 || !nonempty(row.source) || !nonempty(row.medium)) {
      throw new Error('Sessions need a source, medium and nonnegative integer count.');
    }
    const [source, medium] = [row.source, row.medium].map(s => s.trim().toLowerCase());
    for (const field of ['source', 'medium']) {
      const spelling = row[field].trim();
      const key = field + ':' + spelling.toLowerCase();
      if (variants[key] && variants[key] !== spelling) splitCase = true;
      variants[key] = spelling;
    }
    const count = BigInt(row.count);
    total += count;
    if (source === '(direct)' && medium === '(none)') direct += count;
    if ([source, medium].includes('(not set)')) unset += count;
    if (medium === 'referral' && own(source)) self += count;
  }
  if (splitCase) flag('P2', 'SESSION_CASE', 'Sessions', 2, 'Channel names differ only by case',
    'Use one spelling for each source and medium.', 'Split campaign reports');
  if (self) flag('P1', 'SELF_REFERRAL', 'Sessions', 3, 'Store or checkout credited as a referral',
    'Check domain linking and referral exclusions.', 'Original channel lost');
  if (!total) flag('P1', 'NO_SESSIONS', 'Sessions', 3, 'No session data',
    'Include session counts by source and medium.', 'Unknown channel mix');
  else if ((direct + unset) * 100n > total * 30n) flag('P2', 'DARK_SOCIAL', 'Sessions', 2,
    'Direct and unassigned traffic exceeds 30%', 'Check untagged shares and redirects before attributing this traffic.', 'Possible hidden referrals');
  return { total: exact(total), direct: exact(direct), notSet: exact(unset), selfReferrals: exact(self),
    darkSocialBps: bps(direct + unset, total) };
}

function consent(config, add) {
  const matrix = Object.create(null);
  for (const key of signals) {
    const states = Object.create(null);
    for (const region of ['EEA', 'UK']) {
      const value = config?.defaults?.[region]?.[key];
      states[region] = ['denied', 'granted'].includes(value) ? value : 'missing';
    }
    const status = Object.values(states).includes('missing') ? 'Missing'
      : Object.values(states).includes('granted') ? 'Review' : 'Denied';
    matrix[key] = { ...states, status };
    if (status !== 'Denied') add('consent', 'P0', status === 'Missing' ? 'MISSING_CONSENT_FLAG' : 'CONSENT_GRANTED',
      key, 3, `${key} default ${status === 'Missing' ? 'missing or invalid' : 'granted'}`,
      'Set denied defaults in both the EEA and UK before configuration.', 'Consent risk');
  }
  const order = Array.isArray(config?.sequence) ? config.sequence : [];
  const before = order.indexOf('default') >= 0 && order.indexOf('default') < order.indexOf('config');
  if (!before) add('consent', 'P0', 'CONSENT_ORDER', 'Consent Mode', 4,
    'Early defaults unverified', 'Record consent defaults before the first config call.', 'Premature tracking');
  return { consentModeMatrix: matrix, defaultBeforeConfig: before };
}

function tags(data, add) {
  const config = data.tags ?? {};
  const ids = Array.isArray(config.measurementIds) ? config.measurementIds : [];
  const valid = ids.filter(id => typeof id === 'string' && /^G-[A-Z0-9]+$/.test(id));
  if (!valid.length || valid.length !== ids.length) add('tags', 'P1', 'MEASUREMENT_ID', 'GA4', 5,
    'Missing or invalid measurement ID', 'Capture the active G- identifiers for one page load.', 'Unknown destination');
  if (new Set(valid).size < valid.length) add('tags', 'P0', 'DUPLICATE_TAG', 'GA4', 5,
    'Measurement ID fires twice', 'Keep one installation for each destination.', 'Inflated event counts');
  if (data.checkoutDomain.toLowerCase() !== data.storeDomain.toLowerCase() &&
      !(Array.isArray(config.linkerDomains) && config.linkerDomains.some(d => nonempty(d) &&
        d.toLowerCase() === data.checkoutDomain.toLowerCase()))) {
    add('tags', 'P1', 'CHECKOUT_LINKER', 'Checkout', 5, 'Checkout domain absent from linker',
      'Verify the checkout host in cross-domain settings.', 'Broken session continuity');
  }
  for (const key of ['serverSideParity', 'conversionApiParity']) {
    if (config[key] !== true) add('tags', 'P2', 'PARITY_UNVERIFIED', key, 2,
      'Event parity unverified', 'Compare IDs and values across browser and server receipts.', 'Possible conversion drift');
  }
}

export function audit(data) {
  validate(data);
  const findings = [];
  const pillarScores = { ...weights };
  function add(pillar, priority, issue_code, affected_scope, cost, issue, recommended_fix, revenue_accuracy_impact) {
    pillarScores[pillar] = Math.max(0, pillarScores[pillar] - cost);
    findings.push({ priority, pillar, issue_code, affected_scope, issue, recommended_fix, revenue_accuracy_impact });
  }
  const revenue = reconcile(data, add);
  const sessions = attribution(data, add);
  const privacy = consent(data.consentMode, add);
  tags(data, add);
  findings.sort((a, b) => a.priority.localeCompare(b.priority));
  const overallScore = Object.values(pillarScores).reduce((sum, score) => sum + score, 0);
  const [grade, measurementTier] = overallScore >= 90 ? ['A', 'Strong'] : overallScore >= 80 ? ['B', 'Stable']
    : overallScore >= 65 ? ['C', 'Needs attention'] : overallScore >= 50 ? ['D', 'At risk'] : ['F', 'Unreliable'];
  const utmViolations = findings.filter(f => f.pillar === 'utm');
  return {
    store: nonempty(data.store) && !sensitive(data.store) ? data.store : 'Store',
    overallScore, grade, measurementTier, pillarScores,
    counts: { events: data.events.length, orders: data.orders.length, campaigns: data.campaigns.length },
    ...revenue, sessions, utmViolations, ...privacy, findings,
    criticalBlockers: findings.filter(f => f.priority === 'P0'),
    quickWins: findings.filter(f => f.priority === 'P2'),
  };
}

export function backlogCsv(findings) {
  const columns = ['priority', 'pillar', 'issue_code', 'affected_scope', 'issue', 'recommended_fix', 'revenue_accuracy_impact'];
  function cell(text) {
    const safe = /^[\t\r\n]|^\s*[=+\-@]/.test(text) ? "'" + text : text;
    return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
  }
  return [columns.join(','), ...findings.map(row => columns.map(key => cell(row[key])).join(','))].join('\r\n') + '\r\n';
}
