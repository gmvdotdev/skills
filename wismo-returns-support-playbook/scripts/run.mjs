import { reportCss, csv, day, esc, groups, label, number, page, panel, requireRows, round, run, table } from './runtime.mjs';

const fields = ['ticket_id', 'opened_at', 'order_id', 'sku', 'market', 'channel', 'tag', 'subject', 'fulfillment_status', 'ticket_status', 'response_hours'];
const topics = [
  { id: 'refund-delay', name: 'Refund delay', tags: ['refund'], match: /\brefund\b|return (?:credit|payment)/i,
    step: 'Check receipt scan, refund status and local payment posting window',
    reply: 'I can help check your refund. Please share your order number in this thread. Once we confirm receipt and the refund status, we’ll let you know the next step and when to expect another update.' },
  { id: 'damaged', name: 'Damage on arrival', tags: ['damage'], match: /damag|broken|defect|crack|leak/i,
    step: 'Check condition, packaging and approved remedies before promising a replacement',
    reply: 'I’m sorry the item arrived damaged. Please share your order number and, if it’s safe to do so, photos of the item and outer packaging. We’ll review the information and explain the options available under our policy.' },
  { id: 'missing-item', name: 'Missing item', tags: ['missing item'], match: /missing (?:from|item|part)|wrong item|short.ship/i,
    step: 'Check split shipments and compare packing slip with the fulfillment log',
    reply: 'I’m sorry part of your order is missing. Please share the order number and the name of the missing item. We’ll check whether it shipped separately and follow up with what we find.' },
  { id: 'sizing', name: 'Size or fit', tags: ['fit'], match: /\bsize|\bfit\b|too (?:small|large)|exchange/i,
    step: 'Check the market return policy, condition, size chart and exchange stock',
    reply: 'I can help you find a better fit. Please share your order number and the size you received. We’ll check alternative sizes and walk you through any exchange options available for your order.' },
  { id: 'customs', name: 'Customs and duties', tags: ['customs'], match: /\bcustoms\b|\bdut(?:y|ies)\b|import tax/i,
    step: 'Confirm landed-cost terms and carrier instructions for this destination',
    reply: 'We can help clarify the import charges for your order. Please share your order number and the country of delivery. We’ll check the shipping terms and let you know where to verify any carrier charges.' },
  { id: 'wismo', name: 'Where is my order?', tags: ['delivery', 'wismo'], match: /where (?:is|['’]s) my|track(?:ing)?|not (?:arrived|delivered)|delayed (?:order|shipment)/i,
    step: 'Check the tracking scan and delivery promise, then escalate carrier exceptions',
    reply: 'I can help locate your shipment. Please share your order number. We’ll check the latest carrier scan and delivery estimate, then let you know when you can expect another update.' },
  { id: 'other', name: 'Manual triage', tags: [], match: /(?:)/, step: 'Review the original request and route to the appropriate queue',
    reply: 'Thanks for getting in touch. Please tell us what you need help with and include your order number if this is about an existing order.' },
];

await run(input => {
  const seen = new Set();
  const tickets = requireRows(csv(input, fields)).map(row => {
    if (!row.ticket_id || !row.subject || !row.market || !row.channel || seen.has(row.ticket_id)) throw new Error('Tickets need unique IDs, subject, market and channel');
    seen.add(row.ticket_id);
    day(row.opened_at, 'opened_at');
    const tagged = topics.find(topic => topic.tags.includes(row.tag.toLowerCase().trim()));
    const text = topics.filter(topic => topic.id !== 'other' && topic.match.test(row.subject));
    const topic = tagged ?? (text.length > 1 ? text.find(candidate => candidate.id === 'wismo' && /^where\b/i.test(row.subject)) : null) ?? text[0] ?? topics.at(-1);
    return { ...row, topic: topic.id, hours: row.response_hours.trim() ? number(row.response_hours, 'response_hours') : null };
  });
  const causes = topics.map(topic => ({ id: topic.id, name: topic.name, count: tickets.filter(ticket => ticket.topic === topic.id).length }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id, 'en'));
  const bySku = [...groups(tickets.filter(ticket => ticket.sku), ticket => ticket.sku)].map(([sku, matches]) => {
    const top = [...groups(matches, ticket => ticket.topic)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'en'))[0];
    return { sku, tickets: matches.length, topCause: top[0] };
  }).sort((a, b) => b.tickets - a.tickets || a.sku.localeCompare(b.sku, 'en'));
  const responses = tickets.map(ticket => ticket.hours).filter(hours => hours !== null).sort((a, b) => a - b);
  const mid = Math.floor(responses.length / 2);
  const medianResponseHours = !responses.length ? null : round(responses.length % 2 ? responses[mid] : (responses[mid - 1] + responses[mid]) / 2);
  const beyond24h = responses.filter(hours => hours > 24).length;
  const macros = causes.filter(cause => cause.count).map(cause => {
    const topic = topics.find(item => item.id === cause.id);
    return { id: topic.id, title: topic.name, internalReview: topic.step, reply: topic.reply };
  });
  const gorgias = macros.map(macro => ({
    external_id: 'gmv-' + macro.id, name: macro.title, language: 'en', actions: [
      { name: 'setResponseText', title: 'Set response text', type: 'user', arguments: { body_text: macro.reply, body_html: '<p>' + esc(macro.reply) + '</p>' } },
    ],
  }));
  const zendesk = macros.map(macro => ({ macro: { title: macro.title, description: macro.internalReview, active: false,
    actions: [{ field: 'comment_value', value: macro.reply }] } }));
  const title = 'Support & returns playbook';
  const first = macros.find(macro => macro.id === 'wismo') ?? macros[0];
  const ticket = tickets.find(item => item.topic === first.id);
  const marketCount = new Set(tickets.map(item => item.market)).size;
  const wismoShare = (100 * causes.find(cause => cause.id === 'wismo').count / tickets.length).toFixed(1);
  const colors = { wismo: '#0F766E', sizing: '#334155', damaged: '#C2410C', 'refund-delay': '#D97706',
    'missing-item': '#64748B', customs: '#94A3B8', other: '#64748B' };
  const topicName = id => topics.find(topic => topic.id === id).name;
  const draft = macro => `<p class="draft-copy${macro === first ? ' reply' : ''}">${esc(macro.reply)}</p><p class="verify"><strong>Verify first</strong> ${esc(macro.internalReview)}.</p>`;
  const body = `<div class="first-screen">
    <header class="heading">
      <div><span class="eyebrow">Customer operations · Support playbook</span><h1>${esc(title)}</h1></div>
      <div class="status-pills">${label(tickets.length + ' tickets')}${label(wismoShare + '% WISMO', 'teal')}
        ${label(medianResponseHours === null ? 'No reply times recorded' : medianResponseHours + 'h median reply')}${label(macros.length + ' macros')}</div>
    </header>
    <div class="support-grid">
      <section class="ticket" aria-label="Ticket and reply preview">
        <header class="ticket-head lineup">
          <div><b class="mono">#${esc(ticket.ticket_id)}</b><span>${esc(ticket.channel)} · ${esc(ticket.market)}</span>${label(first.title, 'teal')}</div>
          <small class="ticket-status">${esc(ticket.ticket_status || 'Status unknown')}${ticket.hours === null ? '' : ' · Reply ' + ticket.hours + 'h'}</small>
        </header>
        <div class="conversation">
          <div class="buyer">
            <span class="avatar" aria-hidden="true">C</span>
            <div><small>Customer${ticket.order_id ? ' · Order ' + esc(ticket.order_id) : ''} · ${esc(ticket.opened_at)}</small>
              <p class="bubble">${esc(ticket.subject)}</p></div>
          </div>
          <div class="shipment">
            <strong>Order &amp; shipment</strong>
            ${ticket.order_id ? label('Order ' + ticket.order_id) : ''}${ticket.sku ? label('SKU ' + ticket.sku) : ''}
            ${ticket.fulfillment_status ? label(ticket.fulfillment_status, 'amber') : ''}
          </div>
          <section class="composer">
            <header class="lineup"><h2 class="eyebrow">Auto-macro draft · ${esc(first.title)}</h2><div>${label('Gorgias', 'teal')} ${label('Zendesk', 'teal')}</div></header>
            ${draft(first)}
          </section>
        </div>
        <footer class="lineup"><span>Draft only · Human review required</span><code>Insert macro (gmv-${first.id})</code></footer>
      </section>
      <section class="drivers">
        <header class="lineup"><h2 class="eyebrow">Contact &amp; return drivers</h2><small>${tickets.length} tickets · ${marketCount} markets</small></header>
        <div class="drivers-chart">${causes.filter(cause => cause.count).slice(0, 6).map(cause => {
          const share = (100 * cause.count / tickets.length).toFixed(1);
          return `<div class="driver"><div class="lineup"><span>${esc(cause.name)}</span><span class="mono"><b>${share}%</b> <small>(${cause.count})</small></span></div>
            <div class="track" aria-hidden="true"><i style="width:${share}%;background:${colors[cause.id]}"></i></div></div>`;
        }).join('')}</div>
        <div class="top-skus">
          <h2 class="eyebrow">Most contacted SKUs</h2>
          ${bySku.slice(0, 4).map(row => `<div class="lineup"><b class="mono">${esc(row.sku)}</b>${label(topicName(row.topCause))}<small>${row.tickets} tickets</small></div>`).join('') || '<p>No SKUs recorded.</p>'}
        </div>
        <p class="sla"><strong>${beyond24h} replies exceeded 24h</strong> · ${macros.length} macros cover ${(100 * (tickets.length - causes.find(cause => cause.id === 'other').count) / tickets.length).toFixed(1)}% classified volume.</p>
      </section>
    </div>
  </div>
  <div class="macro-grid">${macros.filter(macro => macro !== first).map(macro => panel(macro.title, 'Agent review before replying', draft(macro))).join('')}</div>`
    + panel('Most contacted SKUs', 'Ranked by ticket count', table(['SKU', 'Tickets', 'Top cause'],
      bySku.map(row => [row.sku, row.tickets, topicName(row.topCause)])));
  const css = reportCss + `
body { background: #F4F6F9; color: #0F172A; --surface: #fff; --line: #E2E8F0; --muted: #536278; --soft: #F1F5F9; --accent: #0F766E; }
.first-screen { padding-top: 20px; }
.heading { min-height: 54px; margin-bottom: 16px; }
.heading h1 { font-size: 24px; }
.status-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.pill { font-family: var(--font-mono); color: #475569; border: 1px solid var(--line); }
.pill.teal { color: #115E59; background: #F0FDFA; border-color: #99F6E4; }
.pill.amber { color: #92400E; background: #FFFBEB; border-color: #FDE68A; text-transform: capitalize; }
.support-grid { display: grid; grid-template-columns: minmax(0,1.38fr) minmax(0,1fr); gap: 20px; }
.ticket, .drivers { min-height: 676px; background: white; border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 10px 24px -21px rgb(15 23 42 / .3); }
.ticket { display: flex; flex-direction: column; }
.ticket-head { min-height: 54px; padding: 10px 20px; border-bottom: 1px solid var(--line); }
.ticket-head > div { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ticket-head > div > span:first-of-type { color: var(--muted); font-size: 12px; }
.ticket-status { color: #047857; text-transform: capitalize; }
.ticket-status::before { content: ''; display: inline-block; height: 6px; width: 6px; border-radius: 50%; background: #0F766E; margin: 0 5px 1px 0; }
.conversation { flex: 1; padding: 23px 24px 20px; display: flex; flex-direction: column; gap: 15px; }
.buyer { display: flex; align-items: flex-start; gap: 10px; }
.buyer small { color: #475569; }
.avatar { width: 34px; flex: 0 0 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; color: #475569; background: #E2E8F0; font-weight: 600; }
.bubble { background: #F1F5F9; border-radius: 4px 14px 14px 14px; margin-top: 5px; padding: 14px 16px; font-size: 15px; font-weight: 500; }
.shipment { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px; }
.shipment strong { font-size: 12px; margin-right: 5px; }
.composer { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 14px; background: #F0FDFA; border: 1px solid #99F6E4; border-left: 3px solid #0F766E; border-radius: 10px; padding: 18px 20px; margin-top: 3px; }
.composer header { flex-wrap: wrap; }
.composer .eyebrow { color: #0F766E; font-size: 10.5px; font-weight: 600; }
.draft-copy { font-size: 15px; line-height: 1.65; }
.composer .reply { font-size: 17px; }
.verify { font-size: 12.5px; color: #115E59; border-top: 1px solid #99F6E4; padding-top: 12px; }
.verify strong { display: inline-block; background: #CCFBF1; padding: 2px 6px; border-radius: 4px; margin-right: 5px; }
.ticket footer { color: var(--muted); border-top: 1px solid var(--line); background: #F8FAFC; border-radius: 0 0 14px 14px; padding: 13px 20px; font-size: 11px; flex-wrap: wrap; }
.ticket footer code { color: #115E59; border: 1px solid #99F6E4; background: #F0FDFA; padding: 5px 8px; border-radius: 5px; }
.drivers { padding: 20px; display: flex; flex-direction: column; gap: 14px; }
.drivers h2 { color: #0F172A; }
.drivers small { color: var(--muted); }
.driver { min-height: 52px; font-size: 13px; }
.track { height: 7px; background: #F1F5F9; border-radius: 99px; margin-top: 6px; }
.track i { display: block; border-radius: inherit; height: 100%; }
.top-skus { border-top: 1px solid var(--line); padding-top: 13px; }
.top-skus h2 { margin-bottom: 6px; }
.top-skus .lineup { min-height: 32px; border-bottom: 1px solid var(--line); font-size: 12px; justify-content: start; }
.top-skus .lineup small { margin-left: auto; text-align: right; }
.sla { padding: 9px 10px; color: #854D0E; background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 6px; font-size: 11px; margin-top: auto; }
.macro-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 16px; margin-bottom: 16px; }
.macro-grid .panel { margin: 0; }
.macro-grid .verify { margin-top: 12px; }
@media (max-width: 900px) { .support-grid, .macro-grid { grid-template-columns: 1fr; } .ticket, .drivers { min-height: 0; } }
`;
  return {
    'support-macros.json': { macros, gorgias, zendesk },
    'report.json': { tickets: tickets.length, classified: tickets.length - causes.find(cause => cause.id === 'other').count,
      medianResponseHours, beyond24h, causes, bySku },
    'report.html': page({ title, mode: 'canvas', body, css }),
  };
});
