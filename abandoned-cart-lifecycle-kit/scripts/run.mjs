import { esc, reportCss, cents, currencyCode, money, number, page, panel, run, safeUrl } from './runtime.mjs';
import { emailFiles, mailFrame } from './email.mjs';

const toneCopy = {
  warm: ['Still thinking it over?', 'A little time to make it yours'],
  direct: ['Pick up where you left off', 'Your offer is available for a limited time'],
  playful: ['Take the scenic route back', 'One more reason to get outside'],
};

await run(input => {
  const data = JSON.parse(input);
  const currency = data.currency ?? 'USD';
  if (!data.brand || !data.tone || !data.returns || !data.proof || !data.address || !currencyCode(currency)
      || !/^#[0-9a-f]{6}$/i.test(data.accent) || !safeUrl(data.storeUrl)
      || !Array.isArray(data.products) || !data.products.length || data.products.some(product => !product?.title || !product.sku)) {
    throw new Error('Provide approved brand and policy copy, tone, HTTPS store URL, currency, accent, address and products');
  }
  const incentive = data.incentive;
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(incentive?.code ?? '')) throw new Error('Provide a valid coupon code');
  const percent = number(incentive.percent, 'offer percent', { max: 100 });
  const expiresHours = number(incentive.expiresHours, 'offer expiration', { integer: true, max: 336 });
  const minSubtotalCents = cents(incentive.minSubtotal, 'offer minimum');
  if (!percent || !expiresHours) throw new Error('Offer percent and expiration must be positive');
  const tone = Object.keys(toneCopy).find(key => data.tone.toLowerCase().includes(key)) ?? 'direct';
  const [reminder, last] = toneCopy[tone];
  const brand = { name: data.brand, accent: data.accent, address: data.address };
  const messages = [
    { id: '01-reminder', delayHours: 1, timing: '1 hour · Reminder', subject: reminder, preheader: 'Pick up where you left off.',
      headline: 'Ready when you are.', copy: 'If you’re still deciding, you can pick up where you left off with ' + data.brand + '.',
      feature: data.returns, cta: 'Return to checkout', recovery: true },
    { id: '02-reassurance', delayHours: 24, timing: '24 hours · Reassurance', subject: 'A little more about your gear', preheader: 'Get to know the details before checkout.',
      headline: 'Made for the long way.', copy: data.proof,
      feature: 'Explore the ' + data.products[0].title + ' at ' + data.brand + '. ' + data.returns + '.',
      cta: 'Review your checkout', recovery: true },
    { id: '03-incentive', delayHours: 72, timing: '72 hours · Incentive', subject: last, preheader: percent + '% off eligible orders.',
      headline: 'Take ' + percent + '% off.', copy: 'Use code ' + incentive.code + ' on eligible orders of ' + money(minSubtotalCents, currency) + ' or more.',
      feature: 'Offer expires ' + expiresHours + ' hours after this email is sent.', cta: 'Return to checkout', recovery: true },
  ];
  const suppressions = ['order_placed_since_trigger', 'marketing_not_permitted', 'missing_recovery_url', 'duplicate_recovery_run'];
  const blueprint = {
    brand: data.brand, currency, tone: data.tone, productsReviewed: data.products.length, trigger: 'checkout_started',
    platformEvents: { shopify: 'Abandoned checkout automation', klaviyo: 'Started Checkout' }, delayBasis: 'hours_since_trigger',
    suppressions, steps: messages.map((message, i) => ({
      id: message.id, delayHours: message.delayHours, waitAfterPreviousHours: message.delayHours - (messages[i - 1]?.delayHours ?? 0),
      subject: message.subject, preheader: message.preheader, recheck: suppressions,
      ...(i === 2 ? { offer: { percent, code: incentive.code, expiresHours, minSubtotalCents },
        additionalGates: ['cart_subtotal_meets_minimum', 'offer_active_for_recipient'] } : {}),
      templates: { shopify: message.id + '.shopify.html', klaviyo: message.id + '.klaviyo.html' },
    })),
  };
  const title = 'Abandoned checkout recovery';
  const treatments = {
    [messages[2].id]: { offer: { code: incentive.code, terms: expiresHours + 'h expiry · min ' + money(minSubtotalCents, currency) } },
  };
  const body = `<div class="first-screen">
    <header class="heading">
      <div><span class="eyebrow">${esc(data.brand)} · Lifecycle sequence</span><h1>${esc(title)}</h1></div>
      <div class="sequence" aria-label="Send schedule">${messages.map((message, i) => `<div class="metric${i === 2 ? ' metric--accent' : ''}">
        <span>0${i + 1}</span><strong>${message.delayHours}h</strong><em>${['Reminder', 'Reassurance', percent + '% off'][i]}</em>
      </div>`).join('<span aria-hidden="true">→</span>')}</div>
    </header>
    <div class="email-grid">${messages.map((message, i) => `<article class="mail-card">
      <header>
        <div class="lineup"><span class="eyebrow">0${i + 1} · ${message.delayHours} hour${i ? 's' : ''}</span><small>Consent checked</small></div>
        <h2>${esc(message.subject)}</h2><p>${esc(message.preheader)}</p>
      </header>
      ${mailFrame(message, brand, treatments[message.id])}
    </article>`).join('')}</div>
  </div>` + panel('Send suppression checks', 'Recheck before each message.', '<ul>' + suppressions.map(gate => '<li><code>' + esc(gate) + '</code></li>').join('') + '</ul>');
  const css = reportCss + `
body { background: #F4F1EC; color: #1F1D1A; --surface: #FAF8F4; --line: #E3DDD3; --muted: #6F675D; --accent: ${data.accent}; }
.first-screen { padding-top: 26px; }
.heading { min-height: 72px; border-bottom: 1px solid var(--line); }
.heading h1 { font: 400 28px/1.16 var(--font-serif); letter-spacing: -.02em; }
.heading .eyebrow { font-size: 10px; letter-spacing: .16em; }
.sequence { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; color: var(--muted); }
.sequence .metric { display: flex; align-items: center; gap: 7px; padding: 6px 12px; min-height: 36px; border: 1px solid #DDD6CA; border-radius: 999px; background: var(--surface); }
.sequence .metric span { color: var(--muted); font: 10px var(--font-mono); }
.sequence .metric strong { font: 600 13px var(--font-mono); color: #1F1D1A; }
.sequence em { font-size: 11px; font-style: normal; }
.sequence .metric--accent { background: #EBF0EC; border-color: #A5B7A9; color: #254936; }
.email-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 20px; margin-top: 20px; }
.mail-card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 12px 30px -18px rgb(31 29 26 / .14); overflow: hidden; }
.mail-card header { padding: 10px 16px; min-height: 74px; border-bottom: 1px solid var(--line); }
.mail-card .eyebrow { color: var(--accent); font-size: 10px; }
.mail-card header small { font-size: 10px; white-space: nowrap; }
.mail-card header small::before { content: ''; display: inline-block; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); margin-right: 5px; vertical-align: 2px; }
.mail-card h2 { line-height: 1.15; font-size: 15px; margin-top: 4px; }
.mail-card p { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 11.5px; line-height: 1.35; margin-top: 2px; color: var(--muted); }
.mail-frame { width: 100%; height: 572px; border: 0; display: block; background: #F7F4EE; }
@media (max-width: 950px) { .heading { padding-bottom: 12px; } .mail-card header { min-height: 86px; } }
@media (max-width: 760px) { .email-grid { grid-template-columns: 1fr; } .mail-card header { min-height: 74px; } }
@media print { .mail-card { box-shadow: none; break-inside: avoid; } }
`;
  return {
    ...emailFiles(messages, brand, treatments), 'flow-blueprint.json': blueprint,
    'preview.html': page({ title, mode: 'canvas', body, css }),
  };
});
