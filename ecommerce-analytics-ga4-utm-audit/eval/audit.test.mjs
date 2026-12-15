import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { audit, backlogCsv } from '../scripts/audit.mjs';
import { dashboard } from '../scripts/dashboard.mjs';

const sample = JSON.parse(await readFile(new URL('../assets/sample-analytics-snapshot.json', import.meta.url)));

function baseline() {
  const data = structuredClone(sample);
  data.events = data.events.slice(0, 4);
  data.orders = data.orders.slice(0, 1);
  data.sessions = data.sessions.slice(0, 1);
  data.campaigns = data.campaigns.slice(4);
  for (const flags of Object.values(data.consentMode.defaults)) {
    flags.ad_user_data = flags.ad_personalization = 'denied';
  }
  return data;
}

const codes = data => audit(data).findings.map(f => f.issue_code);

test('a complete single order earns all points and produces a header-only backlog', () => {
  const report = audit(baseline());
  assert.equal(report.overallScore, 100);
  assert.equal(report.grade, 'A');
  assert.deepEqual(report.findings, []);
  assert.equal(backlogCsv(report.findings).trim().split('\n').length, 1);
});

test('integer arithmetic survives totals above the JS safe integer limit', () => {
  const data = baseline();
  const sale = data.events[3].ecommerce;
  sale.items[0].price = '45035996273704.99';
  sale.items[0].quantity = 2;
  sale.value = '90071992547409.98';
  data.orders[0].revenue = '90071992547409.97';
  const report = audit(data);
  assert.equal(report.purchaseChecks[0].itemSumCents, '9007199254740998');
  assert.equal(report.purchaseChecks[0].itemDifferenceCents, 0);
  assert.equal(report.revenueReconciliation.differenceCents, 1);
  assert.match(dashboard(report), /90,071,992,547,409\.98/);
});

test('tax and shipping are included only for the order-total basis', () => {
  const data = baseline();
  const sale = data.events[3].ecommerce;
  sale.shipping = '1.13';
  sale.value = data.orders[0].revenue = '158.75';
  assert.deepEqual(codes(data), ['ITEM_VALUE_MISMATCH']);
  data.valueBasis = 'order_total';
  assert.deepEqual(codes(data), []);
  sale.tax = 'bad';
  assert.deepEqual(codes(data), ['INVALID_CHARGES']);
});

test('variance uses strict boundaries before rounding, including shortfalls', () => {
  const data = baseline();
  data.orders[0].revenue = '1000.00';
  for (const [amount, variance, bps] of [
    ['1050.00', 'within tolerance', 500], ['1050.01', 'warning', 500],
    ['880.00', 'warning', 1200], ['879.99', 'critical', 1200], ['1120.05', 'critical', 1201],
  ]) {
    data.events[3].ecommerce.value = amount;
    const result = audit(data).revenueReconciliation;
    assert.equal(result.variance, variance);
    assert.equal(result.ga4DiscrepancyBps, bps);
  }
  data.orders = [];
  assert.equal(audit(data).revenueReconciliation.ga4DiscrepancyBps, null);
});

test('prototype-like order IDs group safely and count each excess fire once', () => {
  for (const id of ['__proto__', 'constructor', 'toString']) {
    const data = baseline();
    data.orders[0].transaction_id = data.events[3].ecommerce.transaction_id = id;
    data.events.push(data.events[3], data.events[3]);
    const report = audit(data);
    assert.deepEqual(report.duplicateTransactions, [{ transactionId: id, fires: 3, extraRevenueCents: 29600 }]);
    assert.equal(report.revenueReconciliation.deduplicatedDifferenceCents, 0);
  }
});

test('invalid and foreign purchases never inflate revenue', () => {
  for (const value of [0, -1, 'NaN', null, '12.345', true, undefined]) {
    const data = baseline();
    data.events[3].ecommerce.value = value;
    assert.ok(codes(data).includes('INVALID_VALUE'));
    assert.equal(audit(data).revenueReconciliation.ga4RevenueCents, 0);
  }
  const data = baseline();
  data.events[3].ecommerce.currency = 'EUR';
  assert.equal(audit(data).revenueReconciliation.excludedPurchases, 1);
  data.currency = 'ZZZ';
  assert.throws(() => audit(data), /ISO 4217/);
});

test('missing steps, order IDs and each incomplete item field are detected', () => {
  const data = baseline();
  data.events.shift();
  delete data.events.at(-1).ecommerce.transaction_id;
  for (const field of ['item_id', 'item_name', 'price', 'quantity']) {
    const copy = structuredClone(data);
    delete copy.events[0].ecommerce.items[0][field];
    for (const code of ['MISSING_STEP', 'MISSING_TRANSACTION_ID', 'INVALID_ITEMS', 'MISSING_PURCHASE']) {
      assert.ok(codes(copy).includes(code));
    }
  }
});

test('private fields, encoded query values and payload markup stay out of reports', () => {
  const data = baseline();
  data.events[1].nested = [{ user_email: 'private@example.invalid' }];
  data.campaigns = [{ url: 'https://store.example/?phone=5550000' }, { url: 'https://store.example/?x=a%40b' }];
  data.store = '<img src=x>';
  const report = audit(data);
  assert.equal(report.utmViolations.filter(f => f.issue_code === 'URL_PII').length, 2);
  for (const code of ['DATALAYER_PII', 'MISSING_UTM_SOURCE', 'MISSING_UTM_MEDIUM']) assert.ok(codes(data).includes(code));
  assert.doesNotMatch(JSON.stringify(report) + backlogCsv(report.findings) + dashboard(report), /private@|5550000|a%40b/);
  assert.doesNotMatch(dashboard(report), /<img/);
});

test('case splits and self-referrals are distinct from direct traffic', () => {
  const data = baseline();
  data.sessions.push({ source: 'Google', medium: 'organic', count: 20 },
    { source: 'checkout.shopify.com', medium: 'referral', count: 14 });
  assert.deepEqual(codes(data), ['SELF_REFERRAL', 'SESSION_CASE']);
  assert.equal(audit(data).sessions.selfReferrals, 14);
});

test('early config, regional grants and duplicate or incomplete tag setup fail independently', () => {
  const data = baseline();
  data.consentMode.sequence = ['config', 'default'];
  data.consentMode.defaults.UK.ad_storage = 'granted';
  data.tags.measurementIds.push(data.tags.measurementIds[0]);
  data.checkoutDomain = 'pay.stride.example';
  data.tags.serverSideParity = data.tags.conversionApiParity = false;
  assert.deepEqual(codes(data), ['CONSENT_GRANTED', 'CONSENT_ORDER', 'DUPLICATE_TAG',
    'CHECKOUT_LINKER', 'PARITY_UNVERIFIED', 'PARITY_UNVERIFIED']);
  data.tags.linkerDomains.push(data.checkoutDomain);
  assert.ok(!codes(data).includes('CHECKOUT_LINKER'));
});

test('all spreadsheet trigger prefixes are escaped before CSV quoting', () => {
  const row = audit(sample).findings[0];
  for (const prefix of ['=', '+', '-', '@', '\t', '\r', '  =']) {
    const affected_scope = prefix + 'HYPERLINK("x","y")';
    assert.ok(backlogCsv([{ ...row, affected_scope }]).includes(`"'${prefix}HYPERLINK(""x"",""y"")"`));
  }
});

test('a missing item name still allows the price discrepancy to be measured', () => {
  const data = baseline();
  const sale = data.events[3].ecommerce;
  delete sale.items[0].item_name;
  sale.items[0].price = '147.99';
  assert.deepEqual(codes(data), ['INVALID_ITEMS', 'ITEM_VALUE_MISMATCH']);
  assert.equal(audit(data).purchaseChecks[0].itemDifferenceCents, 1);
});

test('internal banners get removal advice only, even with incomplete campaign tags', () => {
  const data = baseline();
  data.campaigns = [{ internal: true, url: 'https://stride.example/?utm_campaign=banner' }];
  assert.deepEqual(codes(data), ['INTERNAL_UTM']);
});
