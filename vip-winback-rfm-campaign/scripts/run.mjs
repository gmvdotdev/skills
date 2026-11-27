import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { esc, reportCss, cards, cents, csv, delimited, money, number, page, panel, pct, requireRows, run, safeUrl, sum, table } from './runtime.mjs';
import { emailFiles, mailFrame } from './email.mjs';

const fields = ['customer_id', 'email', 'recency_days', 'orders', 'lifetime_value', 'market', 'accepts_marketing'];
const segments = ['Champions', 'Loyal', 'At-Risk', 'Hibernating'];
const score = (value, thresholds) => 1 + thresholds.filter(threshold => value >= threshold).length;
const messageDrafts = [
  { id: 'vip-appreciation', timing: 'Champions · Appreciation', subject: 'A thank-you for coming back',
    preheader: 'A note for our most loyal customers.', headline: 'The best part is you.',
    copy: 'Thank you for choosing our gear again and again. We appreciate the places you’ve taken it.',
    feature: 'Explore the latest additions to your everyday carry.', cta: 'Explore new arrivals' },
  { id: 'winback-reminder', timing: 'At-Risk · Win-back', subject: 'Find your next favorite',
    preheader: 'A few fresh ideas for your next trip.', headline: 'The trail is still here.',
    copy: 'It’s been a little while. Looking for an upgrade or a quick replacement? Pick up with the gear you know.',
    feature: 'Browse best sellers or reply if you need help choosing.', cta: 'Browse best sellers' },
];
const exampleBrand = {
  name: 'Your store', accent: '#254936', address: 'Replace with your business mailing address',
  vipUrl: 'https://store.example/collections/new', winbackUrl: 'https://store.example/collections/best-sellers',
};

await run(async (input, inputPath) => {
  const brandPath = join(dirname(inputPath), 'campaign-brand.json');
  const sidecar = await readFile(brandPath, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const brand = sidecar === null ? exampleBrand : JSON.parse(sidecar);
  if (!brand?.name || !brand.address || !/^#[0-9a-f]{6}$/i.test(brand.accent) || !safeUrl(brand.vipUrl) || !safeUrl(brand.winbackUrl)) {
    throw new Error('Campaign brand needs a name, address, hex accent and two approved HTTPS destinations');
  }
  const messages = messageDrafts.map((message, index) => ({ ...message, url: index ? brand.winbackUrl : brand.vipUrl }));
  const rows = requireRows(csv(input, fields));
  const ids = new Set(), emails = new Set();
  const customers = rows.map(row => {
    const email = row.email.trim().toLowerCase();
    if (!row.customer_id || !row.market || ids.has(row.customer_id) || emails.has(email)
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['true', 'false'].includes(row.accepts_marketing)) {
      throw new Error('Records require unique customer IDs and emails, a market and explicit boolean consent');
    }
    ids.add(row.customer_id);
    emails.add(email);
    const recencyDays = number(row.recency_days, 'recency_days', { integer: true });
    const orders = number(row.orders, 'orders', { integer: true });
    const lifetimeValueCents = cents(row.lifetime_value, 'lifetime_value');
    const recency = 5 - [30, 60, 90, 180].filter(threshold => recencyDays > threshold).length;
    const frequency = score(orders, [2, 4, 6, 10]);
    const monetary = score(lifetimeValueCents, [7500, 20000, 45000, 80000]);
    const segment = recency >= 4 && frequency >= 4 && monetary >= 4 ? 'Champions'
      : recency >= 3 && orders >= 2 ? 'Loyal'
        : recency <= 3 && orders >= 3 ? 'At-Risk' : 'Hibernating';
    return {
      customerId: row.customer_id, email, market: row.market, recencyDays, orders, lifetimeValueCents,
      recency, frequency, monetary, segment, acceptsMarketing: row.accepts_marketing === 'true',
    };
  });
  const breakdown = segments.map(segment => {
    const members = customers.filter(row => row.segment === segment);
    return { segment, customers: members.length, contactable: members.filter(row => row.acceptsMarketing).length,
      lifetimeValueCents: sum(members, row => row.lifetimeValueCents) };
  });
  const audience = breakdown.filter(row => ['Champions', 'At-Risk'].includes(row.segment));
  const keys = ['customerId', 'email', 'market', 'recencyDays', 'orders', 'lifetimeValueCents', 'recency', 'frequency', 'monetary', 'segment', 'acceptsMarketing'];
  const ready = customers.filter(row => ['Champions', 'At-Risk'].includes(row.segment) && row.acceptsMarketing);
  const title = 'VIP & win-back segments';
  const treatments = { [messages[0].id]: { variant: 'atelier-dark' }, [messages[1].id]: { variant: 'atelier-warm' } };
  const contactable = customers.filter(row => row.acceptsMarketing).length;
  const body = `<div class="first-screen">
    <header class="heading">
      <div><span class="eyebrow">Retention studio · RFM cohort campaign</span><h1>${esc(title)}</h1></div>
      <span class="eyebrow">${customers.length} profiles · ${contactable} contactable · ${ready.length} campaign-ready</span>
    </header>
    <div class="rfm-layout">
      <section class="vip-letter" aria-label="${esc(messages[0].subject)}">
        <div class="lineup"><span class="eyebrow">${esc(messages[0].timing)}</span><span class="mono">${audience[0].contactable} contactable · ${esc(money(audience[0].lifetimeValueCents))} LTV</span></div>
        ${mailFrame(messages[0], brand, treatments[messages[0].id])}
      </section>
      <div class="rfm-data">
        ${cards([
          { label: 'Profiles scored', value: customers.length, note: '100% scored' },
          { label: 'VIP Champions', value: audience[0].contactable, note: 'of ' + audience[0].customers + ' · ' + money(audience[0].lifetimeValueCents) + ' LTV' },
          { label: 'Win-back At-Risk', value: audience[1].contactable, note: 'of ' + audience[1].customers + ' · ' + money(audience[1].lifetimeValueCents) + ' LTV' },
        ])}
        <section class="rfm-distribution">
          <header class="lineup"><h2 class="eyebrow">RFM segment distribution</h2><small class="mono">Share · Contactable · Lifetime value</small></header>
          ${breakdown.map((row, i) => {
            const share = pct(row.customers, customers.length);
            return `<div class="cohort cohort-${i}">
              <div class="lineup"><strong>${esc(row.segment)}</strong><b class="mono">${esc(money(row.lifetimeValueCents))}</b></div>
              <div class="cohort-track" aria-hidden="true"><i style="width:${share}%"></i></div>
              <div class="lineup"><small>${row.customers} scored · ${row.contactable} contactable</small><small class="mono">${share}%</small></div>
            </div>`;
          }).join('')}
        </section>
        <section class="audience-files">
          <h2 class="eyebrow">Audience exports</h2>
          <div>${[['klaviyo-audience.csv', ready.length], ['shopify-segments.csv', ready.length], ['rfm-segments.csv', customers.length]]
            .map(([file, count]) => `<span><code>${file}</code> <b>${count}</b></span>`).join('')}</div>
          <a href="#winback">Win-back email · “${esc(messages[1].subject)}” ↓</a>
        </section>
      </div>
    </div>
  </div>
  <div class="rfm-layout" id="winback">
    <section class="warm-letter"><h2>${esc(messages[1].subject)}</h2>${mailFrame(messages[1], brand, treatments[messages[1].id])}</section>
    ${panel('Audience readiness', 'Consent checked against the export', table(['Segment', 'Scored', 'Contactable', 'Lifetime spend'],
      breakdown.map(row => [row.segment, row.customers, row.contactable, money(row.lifetimeValueCents)])))}
  </div>`;
  const css = reportCss + `
body { background: #F5F3EE; color: #161B18; --surface: #fff; --line: #E5E0D6; --muted: #555D57; --vip-forest: #12231B; --vip-gold: #C8A96A; }
.first-screen { padding-top: 26px; }
.heading { min-height: 56px; margin-bottom: 16px; }
.heading h1 { font: 400 28px/1.16 var(--font-serif); letter-spacing: -.02em; }
.heading .eyebrow { font-size: 10px; letter-spacing: .15em; }
.rfm-layout { display: grid; grid-template-columns: minmax(0,1.02fr) minmax(0,1fr); gap: 28px; align-items: start; }
.vip-letter { border-radius: 16px; padding: 14px; background: var(--vip-forest); box-shadow: 0 24px 48px -20px rgb(18 35 27 / .38); color: #F6F2E9; }
.vip-letter .lineup { min-height: 38px; padding: 0 6px 6px; font-size: 11px; }
.vip-letter .eyebrow { color: var(--vip-gold); }
.mail-frame { width: 100%; height: 600px; border: 0; border-radius: 10px; display: block; }
.rfm-data { display: grid; gap: 20px; }
.rfm-data > section, .rfm-data .metrics { border: 1px solid var(--line); border-radius: 12px; background: white; }
.rfm-data .metrics { min-height: 148px; grid-template-columns: repeat(3,minmax(0,1fr)); }
.metric { padding: 20px 15px; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
.metric + .metric { border-left: 1px solid var(--line); }
.metric > span { color: var(--muted); font-size: 12px; }
.metric strong { font: 500 42px/1 var(--font-serif); }
.metric:nth-child(2) strong { color: #163326; }
.metric:nth-child(3) strong { color: #9D5024; }
.rfm-distribution { padding: 20px; min-height: 358px; }
.rfm-distribution header { margin-bottom: 10px; flex-wrap: wrap; }
.rfm-distribution .eyebrow, .audience-files .eyebrow { color: #161B18; }
.rfm-distribution small { font-size: 10.5px; color: var(--muted); }
.cohort { min-height: 70px; padding: 6px 0; border-bottom: 1px solid var(--line); }
.cohort:last-child { border: 0; }
.cohort-0 { --cohort: #163326; } .cohort-1 { --cohort: #4D7C5F; }
.cohort-2 { --cohort: #B4652A; } .cohort-3 { --cohort: #A1A1AA; }
.cohort strong::before { content: ''; display: inline-block; width: 7px; height: 7px; margin: 0 7px 2px 0; background: var(--cohort); border-radius: 50%; }
.cohort-track { height: 10px; background: #F2F1ED; border-radius: 3px; margin: 4px 0; }
.cohort-track i { display: block; height: 100%; background: var(--cohort); border-radius: 3px; }
.rfm-data .audience-files { background: #EFECE5; min-height: 120px; padding: 16px 18px; }
.audience-files > div { display: flex; flex-wrap: wrap; gap: 6px; margin: 9px 0; }
.audience-files > div span { background: white; border: 1px solid var(--line); padding: 4px 7px; border-radius: 6px; font-size: 11px; }
.audience-files b { color: #254936; }
.audience-files a { color: #254936; font-size: 12px; }
.warm-letter { padding: 12px; background: #F2E7DD; border-radius: 12px; }
.warm-letter h2 { padding: 8px 12px; }
@media (max-width: 900px) { .rfm-layout { grid-template-columns: 1fr; } }
@media (max-width: 420px) { .metric { padding-inline: 9px; } .vip-letter .lineup { flex-wrap: wrap; } }
@media print { .vip-letter, .warm-letter { break-inside: avoid; box-shadow: none; } }
`;
  return {
    ...emailFiles(messages, brand, treatments),
    'rfm-segments.csv': delimited(keys, customers.map(row => keys.map(key => row[key]))),
    'klaviyo-audience.csv': delimited(['Email', 'RFM Segment'], ready.map(row => [row.email, row.segment])),
    'shopify-segments.csv': delimited(['Email', 'Tags'], ready.map(row => [row.email, 'gmv-rfm-' + row.segment.toLowerCase()])),
    'report.json': { customers: customers.length, contactable: customers.filter(row => row.acceptsMarketing).length,
      campaignEligible: ready.length, breakdown },
    'preview.html': page({ title, mode: 'canvas', body, css }),
  };
});
