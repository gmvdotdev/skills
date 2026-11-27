import { reportCss, cents, currencyCode, day, dayMs, esc, money, number, page, panel, pct, run, sum, table } from './runtime.mjs';

const networks = { visa: 'Visa', mastercard: 'Mastercard' };
const processors = { stripe: 'Stripe', shopify_payments: 'Shopify Payments' };
const reasons = { product_not_received: 'Product not received', fraudulent: 'Fraudulent transaction' };
const reasonCodes = { visa: { product_not_received: ['13.1'], fraudulent: ['10.4'] },
  mastercard: { product_not_received: ['4853', '4855', '53'], fraudulent: ['4837'] } };
const processorFields = {
  stripe: {
    order: 'receipt', payment: 'uncategorized_file', support: 'customer_communication',
    policy: 'refund_policy / refund_policy_disclosure', refund: 'refund_refusal_explanation or uncategorized_file',
    shipping_address: 'shipping_address', delivery: 'shipping_documentation / shipping_tracking_number',
    delivery_window: 'shipping_date / shipping_documentation', carrier_notice: 'customer_communication',
    buyer_link: 'customer_communication or uncategorized_file', payment_checks: 'uncategorized_file', authentication: 'uncategorized_file',
  },
  shopify_payments: {
    order: 'Order details', payment: 'Payment authorization', support: 'Customer communications',
    policy: 'Store policies', refund: 'Refund and cancellation records', shipping_address: 'Shipping address verification',
    delivery: 'Tracking and proof of delivery', delivery_window: 'Delivery confirmation', carrier_notice: 'Carrier communication',
    buyer_link: 'Customer communications or account records', payment_checks: 'Payment authorization records', authentication: 'Payment authorization records',
  },
};
const datePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const timestamp = value => {
  if (typeof value !== 'string' || !datePattern.test(value) || !Number.isFinite(Date.parse(value))) return null;
  try { day(value.slice(0, 10)); return Date.parse(value); } catch { return null; }
};
const text = value => typeof value === 'string' && Boolean(value.trim());

await run(raw => {
  const data = JSON.parse(raw);
  const { order = {}, payment = {}, shipment = {}, policy = {}, refund = {} } = data;
  const { network, processor, reason, reasonCode } = data;
  if (!Object.hasOwn(networks, network) || !Object.hasOwn(processors, processor) || !Object.hasOwn(reasons, reason)
      || !text(reasonCode) || !text(data.caseId) || !Array.isArray(data.events) || !currencyCode(order.currency)) {
    throw new Error('Provide a supported network, processor, reason, case reference, events and order currency');
  }
  const asOf = day(data.asOf, 'asOf');
  const deadline = day(data.deadline, 'deadline');
  const amount = cents(order.amount, 'order amount');
  const discount = cents(order.discount ?? 0, 'order discount');
  const orderAt = timestamp(order.placedAt);
  const authAt = timestamp(payment.authorizedAt);
  const deliveredAt = timestamp(shipment.deliveredAt);
  const acknowledged = timestamp(policy.acknowledgedAt);
  const refundAt = timestamp(refund.checkedAt);
  const events = data.events.map(event => {
    const at = timestamp(event.at);
    if (at === null || !text(event.detail) || !text(event.kind) || !text(event.reference) || at >= asOf + dayMs) {
      throw new Error('Every event needs a historical timestamp, type, detail and redacted reference');
    }
    return { at: new Date(at).toISOString(), kind: event.kind, detail: event.detail, reference: event.reference };
  }).sort((a, b) => a.at.localeCompare(b.at, 'en'));
  if (orderAt === null || orderAt >= asOf + dayMs) throw new Error('Order timestamp must precede the case snapshot');
  const support = events.filter(event => event.kind === 'support' && Date.parse(event.at) >= orderAt);
  const items = (order.items ?? []).map(item => {
    if (!text(item.sku) || !text(item.name)) throw new Error('Provide redacted item SKUs and names');
    return { sku: item.sku, name: item.name, quantity: number(item.quantity, 'item quantity', { integer: true }),
      unitAmountCents: cents(item.amount, 'item amount') };
  });
  const merchandise = sum(items, item => item.unitAmountCents * item.quantity);
  const checks = [];
  const add = (id, name, present, reference, next, required = true) => checks.push({
    id, name, status: present ? 'present' : 'missing', required, reference: present ? reference : '', next: present ? '' : next,
    processorField: processorFields[processor][id] ?? null,
  });
  add('reason_code', 'Network reason code', reasonCodes[network][reason].includes(reasonCode), networks[network] + ' ' + reasonCode,
    'Confirm the reason code and category with your processor');
  add('order', 'Itemized order confirmation', text(order.id) && text(order.shipMarket) && items.some(item => item.quantity > 0),
    order.id, 'Attach the itemized receipt with order and destination references');
  add('payment', 'Payment authorization', authAt !== null && authAt >= orderAt && authAt < asOf + dayMs && payment.result === 'authorized' && text(payment.authorizationRef),
    payment.authorizationRef, 'Attach redacted processor authorization and transaction records');
  add('support', 'Customer communications', support.length > 0, support.map(event => event.reference).join(', '),
    'Collect dated messages and delivery communications');
  add('policy', 'Policy shown at purchase', text(policy.summary) && text(policy.snapshotRef) && acknowledged !== null && acknowledged <= orderAt,
    policy.snapshotRef, 'Attach the dated policy and evidence it was shown or accepted');
  add('refund', 'Refund ledger', refundAt !== null && refundAt >= orderAt && refundAt < asOf + dayMs && ['none', 'partial', 'full'].includes(refund.status) && text(refund.ledgerRef),
    refund.ledgerRef, 'Check credits and attach the processor refund record or ledger snapshot');
  add('shipping_address', 'Checkout address matched', order.shippingAddressMatched === true, 'Destination match · ' + order.shipMarket,
    'Compare destination evidence with the order address using redacted records');
  add('delivery', 'Carrier tracking and proof of delivery', text(shipment.carrier) && text(shipment.trackingRef) && text(shipment.proofRef)
    && shipment.status === 'delivered' && deliveredAt !== null && deliveredAt >= orderAt && deliveredAt < asOf + dayMs,
    [shipment.carrier, shipment.trackingRef, shipment.proofRef].join(' · '), 'Attach carrier tracking and signed or photo proof of delivery');
  if (reason === 'product_not_received') {
    let promised = null;
    try { promised = day(shipment.promisedBy, 'promisedBy'); } catch { /* flagged in checklist */ }
    add('delivery_window', 'Delivered within promised window', promised !== null && promised >= day(order.placedAt.slice(0, 10)) && deliveredAt !== null
      && deliveredAt >= orderAt && deliveredAt < promised + dayMs, shipment.promisedBy,
    'Verify the agreed delivery date and document any exception');
    add('carrier_notice', 'Delivery notification confirmed', events.some(event => event.kind === 'carrier_notice'),
      events.find(event => event.kind === 'carrier_notice')?.reference, 'Collect a sent delivery notice or confirmation record');
  } else {
    const matches = ['match', 'no_match', 'unavailable'];
    add('payment_checks', 'AVS and CVV result codes', matches.includes(payment.avs) && matches.includes(payment.cvv),
      'AVS ' + payment.avs + ' · CVV ' + payment.cvv, 'Collect processor result codes without card data');
    add('buyer_link', 'Evidence linking buyer to purchase', text(data.cardholderEvidenceRef), data.cardholderEvidenceRef,
      'Collect verified purchase acknowledgment, account history or processor authentication evidence');
    add('authentication', '3-D Secure authentication', payment.threeDS === 'authenticated', payment.authorizationRef,
      'Check the authenticated transaction record if available', false);
  }
  add('amount_reconciles', 'Merchandise amount reconciles', items.length > 0 && merchandise - discount === amount,
    money(merchandise, order.currency) + ' less ' + money(discount, order.currency), 'Reconcile line amounts and discount to the disputed merchandise amount', false);
  const required = checks.filter(check => check.required);
  const missing = required.filter(check => check.status === 'missing');
  const evidenceScore = pct(required.length - missing.length, required.length);
  const daysLeft = (deadline - asOf) / dayMs;
  const audit = { caseId: data.caseId, network, processor, reason, reasonCode, asOf: data.asOf, deadline: data.deadline,
    daysLeft, required: required.length, present: required.length - missing.length, missingRequired: missing.length,
    evidenceScore, orderAmountCents: amount, currency: order.currency, refundStatus: refund.status ?? 'unknown',
    timelineEvents: events.length, checks, timeline: events };
  const title = 'Dispute evidence dossier';
  const keyEvents = [...new Set([
    events.find(event => event.kind === 'order'),
    events.find(event => Date.parse(event.at) === deliveredAt && event.kind === 'shipment'),
    events.find(event => event.kind === 'dispute'),
    events.at(-1),
    ...events.slice(-4).reverse(),
  ].filter(Boolean))].slice(0, 4).sort((a, b) => a.at.localeCompare(b.at, 'en'));
  const chronology = list => '<ol class="timeline">' + list.map(event => `<li>
    <time class="mono" datetime="${esc(event.at)}">${esc(event.at.slice(5, 16).replace('T', ' '))}</time>
    <span>${esc(event.detail)} <small class="muted mono">· ${esc(event.reference)}</small></span>
  </li>`).join('') + '</ol>';
  const checkList = list => '<ul>' + list.map(check => {
    const present = check.status === 'present';
    return `<li class="${present ? 'present' : 'missing'}"><span class="check-mark" aria-label="${present ? 'Present' : 'Missing'}">${present ? '✓' : '!'}</span>
      <strong>${esc(check.name)}</strong><span class="check-ref mono">${present ? esc(check.reference) : 'Missing · ' + (check.required ? 'Required' : 'Optional')}</span></li>`;
  }).join('') + '</ul>';
  const middle = Math.ceil(checks.length / 2);
  const body = `<div class="first-screen">
    <article class="paper">
      <header class="case-header">
        <div><span class="eyebrow">Representment evidence dossier · ${processors[processor]} · ${networks[network]} reason code ${esc(reasonCode)}</span>
          <h1>${esc(title)}</h1>
          <p class="case-meta mono"><span>Case ${esc(data.caseId)}</span><span>Order ${esc(order.id || '—')}</span><span>Disputed ${esc(money(amount, order.currency))} ${esc(order.currency)}</span>
            <span>Due ${esc(data.deadline)} (${daysLeft < 0 ? 'deadline passed' : daysLeft + ' days remaining'})</span></p>
        </div>
        <div class="stamp"><strong>${evidenceScore}% ready</strong><small>${audit.present} of ${audit.required} required verified</small></div>
      </header>
      <section class="evidence">
        <header class="lineup"><h2 class="eyebrow">Section I · Evidence index (${reasons[reason]})</h2><small>${checks.length} checks audited · ${missing.length} action required</small></header>
        <div class="check-grid">${checkList(checks.slice(0, middle))}${checkList(checks.slice(middle))}</div>
      </section>
      <div class="case-footer">
        <section><h2 class="eyebrow">Key chronology (${keyEvents.length} of ${events.length} documented events · UTC)</h2>${chronology(keyEvents)}</section>
        <aside class="action ${missing.length ? 'gap' : ''}">
          <h2 class="eyebrow">${missing.length ? missing.length + ' evidence gap' + (missing.length === 1 ? '' : 's') + ' before submission' : 'Required evidence verified'}</h2>
          ${missing.length ? missing.map(check => '<p>' + esc(check.next) + '.</p>').join('') : '<p>Review the attachments and processor deadline before submitting.</p>'}
          <small>Refund ledger ${esc(refund.ledgerRef || 'reference unavailable')}${audit.refundStatus === 'none' ? ' confirms no refund issued.' : ' · status ' + esc(audit.refundStatus) + '.'}</small>
        </aside>
      </div>
    </article>
  </div>
  <article class="paper second-page">
    ${panel('Order and delivery timeline', 'UTC · redacted references', chronology(events))}
    ${panel('Disputed items', 'Order ' + order.id, table(['SKU', 'Product', 'Qty', 'Unit amount'],
      items.map(item => [item.sku, item.name, item.quantity, money(item.unitAmountCents, order.currency)])))}
  </article>`;
  const css = reportCss + `
body { background: #ECEEF2; color: #18181B; --surface: #FDFCF9; --line: #E5E0D6; --muted: #655E59; --accent: #166534; }
.first-screen { padding-top: 24px; }
.paper { width: min(100%,1120px); margin: auto; padding: 30px 42px 28px; background: var(--surface); border: 1px solid #DFDBD2; border-radius: 3px; box-shadow: 0 1px 2px rgb(15 23 42 / .05), 0 22px 48px -20px rgb(15 23 42 / .18); }
.first-screen .paper { min-height: 748px; }
.case-header { display: flex; align-items: start; justify-content: space-between; gap: 24px; min-height: 116px; padding-bottom: 14px; border-bottom: 3px double #18181B; }
.case-header .eyebrow { font-size: 10px; letter-spacing: .14em; }
.case-header h1 { font: 500 34px/1.15 var(--font-serif); letter-spacing: -.02em; margin: 7px 0 9px; }
.case-meta { display: flex; flex-wrap: wrap; gap: 3px 13px; font-size: 11px; text-transform: uppercase; color: #4B5563; }
.case-meta span + span::before { content: '·'; margin-right: 11px; }
.stamp { flex-shrink: 0; display: grid; place-items: center; margin: 7px 4px; background: #F0FDF4; border: 2px solid #166534; outline: 1px solid rgb(22 101 52 / .35); outline-offset: 3px; border-radius: 4px; padding: 9px 16px; transform: rotate(-2.5deg); color: #166534; font-family: var(--font-mono); text-transform: uppercase; }
.stamp strong { font-size: 24px; font-weight: 700; letter-spacing: .04em; }
.stamp small { font-size: 9.5px; }
.evidence { margin-top: 20px; min-height: 342px; }
.evidence header { padding-bottom: 10px; border-bottom: 1px solid var(--line); }
.evidence h2, .case-footer h2 { color: #18181B; }
.evidence header small { color: var(--muted); font-size: 11px; }
.check-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 36px; }
.check-grid ul { list-style: none; padding: 0; margin: 0; }
.check-grid li { display: grid; grid-template-columns: 15px minmax(0,1fr) minmax(0,.68fr); gap: 6px; align-items: center; min-height: 44px; padding: 4px 5px; border-bottom: 1px solid #ECE7DE; font-size: 13px; }
.check-grid strong { font-weight: 500; }
.check-mark { color: #166534; font-weight: 700; }
.check-ref { text-align: right; color: #57534E; font-size: 11.5px; line-height: 1.2; }
.check-grid .missing { background: #FFF7ED; color: #9A3412; }
.missing :is(.check-mark,.check-ref) { color: inherit; font-weight: 600; }
.missing .check-ref { text-transform: uppercase; }
.case-footer { display: grid; grid-template-columns: minmax(0,1.25fr) minmax(0,.75fr); gap: 32px; padding-top: 17px; border-top: 1px solid #DDD8CE; min-height: 186px; }
.timeline { padding: 0; list-style: none; margin: 8px 0 0; }
.timeline li { display: grid; grid-template-columns: 94px 1fr; gap: 6px; padding: 6px 0 6px 12px; border-left: 1px solid #D6D1C6; position: relative; font-size: 12px; line-height: 1.3; }
.timeline li::before { content: ''; position: absolute; width: 5px; height: 5px; left: -3px; top: 12px; border-radius: 50%; background: #78716C; }
.timeline time { color: #655E59; }
.timeline small { font-size: 10px; }
.action { align-self: start; padding: 14px 16px; border: 1px solid #BBDFC8; border-left: 3px solid #166534; background: #F0FDF4; }
.action.gap { border-color: #FDBA74; border-left-color: #9A3412; background: #FFF7ED; }
.action.gap h2 { color: #9A3412; }
.action p { margin: 9px 0; font-weight: 500; }
.action small { color: #655E59; font-size: 11px; }
.second-page .panel { padding: 0; border: 0; }
.second-page h2 { font: 500 24px/1.2 var(--font-serif); }
@media (max-width: 900px) {
  .paper { padding: 20px; }
  .first-screen .paper, .case-header, .case-footer, .evidence { min-height: auto; }
  .case-header { flex-wrap: wrap; }
  .evidence { margin-bottom: 20px; }
}
@media (max-width: 650px) { .check-grid, .case-footer { grid-template-columns: 1fr; gap: 10px; } }
@media print { .paper { border: 0; box-shadow: none; width: 100%; } .second-page { break-before: page; } .timeline li, .check-grid li { break-inside: avoid; } }
`;
  return { 'evidence-checklist.json': audit, 'dispute-dossier.html': page({ title, mode: 'canvas', body, css }) };
});
