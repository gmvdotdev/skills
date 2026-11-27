import { esc, reportCss, cards, cents, csv, day, dayMs, groups, isoDay, label, money, page, panel, pct, percent, requireRows, round, run, sum, table } from './runtime.mjs';

const fields = ['order_id', 'date', 'sku', 'channel', 'market', 'gross_sales', 'discount', 'refund', 'payment_fee', 'cogs'];
const moneyFields = fields.slice(5);
const net = row => row.gross_sales - row.discount - row.refund;
const grossProfit = row => net(row) - row.cogs;
const dollars = value => value / 100;

function summarize(rows) {
  const orders = new Set(rows.map(row => row.order_id)).size;
  const gross = sum(rows, row => row.gross_sales);
  const discounts = sum(rows, row => row.discount);
  const refunds = sum(rows, row => row.refund);
  const fees = sum(rows, row => row.payment_fee);
  const cogs = sum(rows, row => row.cogs);
  const sales = sum(rows, net);
  const profit = sum(rows, grossProfit);
  return {
    orders, grossSales: dollars(gross), discounts: dollars(discounts), refunds: dollars(refunds),
    netSales: dollars(sales), cogs: dollars(cogs), paymentFees: dollars(fees), grossProfit: dollars(profit),
    contribution: dollars(profit - fees), aov: orders ? round(sales / orders / 100) : null,
    refundRatePct: pct(refunds, gross - discounts), grossMarginPct: sales > 0 ? pct(profit, sales) : null,
    netSalesCents: sales,
  };
}

await run(input => {
  const rows = requireRows(csv(input, fields)).map((row, index) => {
    if (fields.slice(0, 5).some(key => !row[key].trim())) throw new Error('Missing identifier on row ' + (index + 2));
    const parsed = { ...row, timestamp: day(row.date) };
    for (const key of moneyFields) parsed[key] = cents(row[key], key);
    return parsed;
  });
  const end = Math.max(...rows.map(row => row.timestamp));
  const start = end - 6 * dayMs;
  const prior = rows.filter(row => row.timestamp >= start - 7 * dayMs && row.timestamp < start);
  const recent = rows.filter(row => row.timestamp >= start);
  const previous = summarize(prior);
  const all = summarize(recent);
  const wowPct = previous.netSalesCents > 0 ? pct(all.netSalesCents - previous.netSalesCents, previous.netSalesCents) : null;
  const skus = [...groups(recent, row => row.sku)].map(([sku, sales]) => ({ sku, ...summarize(sales) }))
    .sort((a, b) => b.grossProfit - a.grossProfit || a.sku.localeCompare(b.sku, 'en'));
  const channels = [...groups(recent, row => row.channel)].map(([channel, sales]) => ({ channel, ...summarize(sales) }))
    .sort((a, b) => b.netSales - a.netSales || a.channel.localeCompare(b.channel, 'en'));
  const alerts = [
    ...skus.filter(sku => sku.grossProfit < 0).map(sku => ({ scope: sku.sku, type: 'Negative gross profit', detail: money(sku.grossProfit * 100) })),
    ...channels.filter(group => group.refundRatePct >= 12).map(group => ({ scope: group.channel, type: 'High refund rate', detail: percent(group.refundRatePct) })),
    ...(wowPct !== null && wowPct <= -10 ? [{ scope: 'Store', type: 'Net sales slowdown', detail: percent(wowPct) }] : []),
  ];
  const daily = Array.from({ length: 7 }, (_, i) => {
    const date = isoDay(start + i * dayMs);
    return { date, ...summarize(recent.filter(row => row.date === date)) };
  });
  const report = {
    currency: 'USD', inputRows: rows.length, period: { start: isoDay(start), end: isoDay(end), priorStart: isoDay(start - 7 * dayMs) },
    current: all, previous, wowPct, topSkus: skus.slice(0, 3), worstSkus: skus.slice(-3).reverse(), channels, daily, alerts,
  };
  const title = 'Sales & profit health';
  const best = report.topSkus[0], worst = report.worstSkus[0];
  const signedMoney = value => (value > 0 ? '+' : '') + money(value * 100);
  const series = [
    { name: 'Net sales', color: 'var(--series-sales)', values: daily.map(row => row.netSales) },
    { name: 'Gross profit', color: 'var(--series-profit)', values: daily.map(row => row.grossProfit) },
  ];
  const values = series.flatMap(item => item.values);
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(1, ...values);
  const scale = 10 ** Math.floor(Math.log10(maximum - minimum));
  const unit = Math.max(1, Math.ceil((maximum - minimum) / (5 * scale)) * scale);
  const low = Math.floor(minimum / unit) * unit;
  const high = Math.ceil(maximum / unit) * unit;
  const x = index => 58 + index * 97;
  const y = value => 24 + (high - value) * 274 / (high - low);
  const grid = Array.from({ length: (high - low) / unit + 1 }, (_, index) => low + index * unit);
  const chart = `<svg viewBox="0 0 680 340" role="img" aria-label="Daily net sales and gross profit">
    <defs><linearGradient id="sales-area" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="24" y2="${Math.max(25, y(0))}"><stop stop-color="#818cf8" stop-opacity=".24"/><stop offset="1" stop-color="#818cf8" stop-opacity="0"/></linearGradient></defs>
    ${grid.map(value => `<path class="${value === 0 ? 'zero' : 'gridline'}" d="M58 ${y(value)}H640"/><text x="0" y="${y(value) + 4}">${esc('$' + Math.round(value))}</text>`).join('')}
    ${series.map(({ name, color, values }, index) => {
      const path = values.map((value, i) => `${i ? 'L' : 'M'}${x(i)} ${y(value)}`).join(' ');
      return (index === 0 ? `<path d="${path} L640 ${y(0)} H58 Z" fill="url(#sales-area)"/>` : '')
        + `<path d="${path}" fill="none" stroke="${color}" stroke-width="${index ? 2 : 2.2}" stroke-linejoin="round"/>`
        + values.map((value, i) => `<circle cx="${x(i)}" cy="${y(value)}" r="${value < 0 ? 4 : 3}" fill="${value < 0 ? 'var(--surface)' : color}" stroke="${value < 0 ? 'var(--negative)' : color}" stroke-width="1.5"><title>${esc(name + ' · ' + daily[i].date + ' · ' + money(value * 100))}</title></circle>`).join('');
    }).join('')}
    ${daily.map((row, i) => `<text text-anchor="middle" x="${x(i)}" y="327">${row.date.slice(5)}</text>`).join('')}
  </svg>`;
  const bridge = [
    ['Gross merchandise sales', all.grossSales, '#E2E8F0'],
    ['Discounts & refunds', -(all.discounts + all.refunds), '#F87171'],
    ['Cost of goods sold', -all.cogs, '#64748B'],
    ['Processing fees', -all.paymentFees, '#475569'],
    ['Contribution after fees', all.contribution, '#34D399'],
  ];
  const featuredAlerts = [
    ...alerts.filter(alert => alert.type === 'Negative gross profit').sort((a, b) => skus.findIndex(sku => sku.sku === b.scope) - skus.findIndex(sku => sku.sku === a.scope)),
    ...alerts.filter(alert => alert.type === 'Net sales slowdown'),
  ].slice(0, 3);
  const body = `<div class="first-screen">
    <header class="terminal lineup">
      <div class="lineup"><span class="eyebrow status">Merchandise finance</span><span class="muted">/</span><h1 class="term-title">${esc(title)}</h1></div>
      <div class="lineup mono"><span>USD · ${report.period.start} – ${report.period.end}</span>${label(alerts.length + ' alerts', 'warn')}</div>
    </header>
    <div class="metrics">
      <section class="metric net"><span class="eyebrow">Net sales (7d)</span>
        <div class="net-value"><strong>${esc(money(all.netSalesCents))}</strong>${label(percent(wowPct) + ' WoW', wowPct < 0 ? 'bad' : 'good')}</div>
        <small>${all.orders} orders · prior ${esc(money(previous.netSalesCents))}</small>
      </section>
      ${cards([
        { label: 'Gross sales', value: money(all.grossSales * 100), note: all.orders + ' distinct orders' },
        { label: 'Gross margin', value: percent(all.grossMarginPct), note: money(all.grossProfit * 100) + ' gross profit' },
        { label: 'Refund rate', value: percent(all.refundRatePct), note: money(all.refunds * 100) + ' in refunds' },
        { label: 'Average order', value: money(all.aov * 100), note: 'Net merchandise sales' },
      ])}
    </div>
    <div class="finance-grid">
      <section class="panel trend">
        <header class="lineup"><h2>Merchandise performance</h2><div class="legend">${series.map(({ name, color }) => `<span style="--series:${color}">${name}</span>`).join('')}</div></header>
        ${chart}
        <div class="comparisons">
          ${best ? label('Best: ' + best.sku + ' ' + signedMoney(best.grossProfit) + ' (' + percent(best.grossMarginPct) + ')', 'good') : ''}
          ${worst && worst !== best ? label('Drag: ' + worst.sku + ' ' + signedMoney(worst.grossProfit), 'bad') : ''}
        </div>
      </section>
      <section class="panel bridge"><header><h2>Profit bridge</h2><p>Current seven-day period</p></header>
        <div class="bridge-lines">${bridge.map(([name, value, color], index) => `<div class="bridge-row">
          <div class="lineup"><span>${esc(name)}</span><strong class="mono">${esc(money(value * 100))}</strong></div>
          <div class="track"><i style="width:${Math.min(100, Math.abs(value) / Math.max(1, all.grossSales) * 100)}%;background:${color}"></i></div>
          ${index === bridge.length - 1 ? `<small>${percent(pct(value, all.grossSales))} of gross</small>` : ''}
        </div>`).join('')}</div>
        <div class="exceptions"><h3 class="eyebrow">Active exceptions</h3>${(featuredAlerts.length ? featuredAlerts : alerts.slice(0, 3)).map(alert =>
          `<div class="lineup"><span class="mono">${esc(alert.scope)}</span><span>${esc(alert.type)}</span><strong class="mono">${esc(alert.detail)}</strong></div>`).join('') || '<p class="small muted">No exceptions in this period.</p>'}</div>
      </section>
    </div>
  </div>` + panel('SKU profitability', 'Highest and lowest gross profit', table(['SKU', 'Net sales', 'Gross profit', 'Margin'],
    [...new Set([...report.topSkus, ...report.worstSkus])].map(sku => [sku.sku, money(sku.netSalesCents), money(sku.grossProfit * 100), percent(sku.grossMarginPct)])))
    + panel('Exception queue', 'Thresholds applied to the current week', table(['Scope', 'Signal', 'Observed'],
      alerts.length ? alerts.map(alert => [alert.scope, alert.type, { html: label(alert.detail, 'warn') }]) : [['Store', 'No exceptions', '—']]))
    + panel('Sales by channel', 'Current period totals', table(['Channel', 'Orders', 'Net sales', 'Refund rate'],
      channels.map(row => [row.channel, row.orders, money(row.netSalesCents), percent(row.refundRatePct)])));
  const css = reportCss + `
body {
  background: #0B0D11; color: #F5F7FA; --surface: #11141B; --line: rgba(255,255,255,.08);
  --muted: #98A0AE; --soft: #161A23; --series-sales: #818CF8; --series-profit: #34D399; --negative: #F87171;
}
.terminal { min-height: 48px; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 11.5px; }
.terminal .eyebrow { white-space: nowrap; }
.status::before { display: inline-block; content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--series-profit); margin-right: 9px; }
.term-title { font-size: 15px; font-weight: 500; color: #F5F7FA; letter-spacing: 0; }
.pill { white-space: nowrap; font-family: var(--font-mono); }
.pill.warn { color: #FBBF24; background: rgb(251 191 36 / .12); border: 1px solid rgb(251 191 36 / .24); }
.pill.bad { color: var(--negative); background: rgb(248 113 113 / .12); }
.pill.good { color: var(--series-profit); background: rgb(52 211 153 / .12); }
.first-screen > .metrics { grid-template-columns: minmax(0, .52fr) minmax(0, 1fr); gap: 16px; margin: 16px 0 18px; }
.metrics .metrics { grid-template-columns: repeat(4,minmax(0,1fr)); }
.net, .metrics .metrics { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; }
.metric { padding: 16px; min-height: 140px; display: flex; flex-direction: column; justify-content: center; gap: 6px; }
.metric + .metric { border-left: 1px solid rgba(255,255,255,.05); }
.metric > strong { font-size: 28px; }
.metric > span { color: var(--muted); font-size: 12px; }
.metric:nth-child(2) > strong { color: var(--series-profit); }
.metric:nth-child(3) > strong { color: var(--negative); }
.net-value { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.net-value strong { color: white; font-size: 52px; line-height: 1; font-weight: 500; letter-spacing: -.04em; }
.finance-grid { display: grid; grid-template-columns: minmax(0,1.52fr) minmax(0,1fr); gap: 18px; }
.finance-grid .panel { min-height: 536px; margin: 0; padding: 21px 22px; }
.finance-grid h2 { font-size: 15px; font-weight: 500; }
.trend { display: flex; flex-direction: column; justify-content: space-between; }
.legend { display: flex; flex-wrap: wrap; gap: 8px; }
.legend span { border: 1px solid var(--line); border-radius: 20px; padding: 3px 8px; font-size: 11px; color: var(--muted); }
.legend span::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 5px; border-radius: 50%; background: var(--series); }
.trend svg { width: 100%; display: block; overflow: visible; }
.trend text { fill: var(--muted); font: 11px var(--font-mono); }
.gridline { stroke: rgb(255 255 255 / .08); stroke-dasharray: 3 4; }
.zero { stroke: rgb(255 255 255 / .19); }
.comparisons { border-top: 1px solid var(--line); padding-top: 20px; display: flex; gap: 10px; flex-wrap: wrap; }
.bridge-lines { display: grid; gap: 16px; }
.bridge-row { font-size: 13px; }
.track { margin-top: 6px; background: #212630; border-radius: 99px; height: 6px; }
.track i { display: block; border-radius: inherit; height: 100%; }
.bridge-row:last-child { border-top: 1px dashed var(--line); padding-top: 15px; color: var(--series-profit); }
.bridge-row small { display: block; margin-top: 6px; color: var(--muted); }
.exceptions { margin-top: 19px; padding-top: 13px; border-top: 1px solid var(--line); }
.exceptions h3 { margin: 0 0 6px; }
.exceptions .lineup { font-size: 12px; padding: 4px 0; }
.exceptions strong { color: var(--negative); margin-left: auto; }
@media (max-width: 900px) {
  .finance-grid, .first-screen > .metrics { grid-template-columns: 1fr; }
  .finance-grid .panel { min-height: auto; }
  .trend svg { margin: 20px 0; }
}
@media (max-width: 550px) { .terminal { flex-wrap: wrap; padding: 10px 0; } .metrics .metrics { grid-template-columns: repeat(2,minmax(0,1fr)); } }
`;
  return { 'report.json': report, 'dashboard.html': page({ title, mode: 'canvas', body, css }) };
});
