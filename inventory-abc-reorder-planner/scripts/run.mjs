import { esc, reportCss, cards, cents, csv, day, dayMs, delimited, isoDay, money, number, page, panel, pct, requireRows, round, run, sum, table } from './runtime.mjs';

const fields = ['as_of', 'sku', 'title', 'location', 'on_hand', 'inbound', 'inbound_date', 'daily_30d', 'unit_price', 'unit_cost', 'lead_days'];
const whole = { integer: true };
const demandScale = 1_000_000;

await run(input => {
  const seen = new Set();
  const rows = requireRows(csv(input, fields)).map(row => {
    if (!row.sku || !row.title || !row.location || seen.has(row.sku)) throw new Error('Each row needs a unique SKU, title and location');
    seen.add(row.sku);
    const asOf = day(row.as_of, 'as_of');
    const onHand = number(row.on_hand, 'on_hand', whole);
    const inbound = number(row.inbound, 'inbound', whole);
    const inboundDate = inbound ? day(row.inbound_date, 'inbound_date') : null;
    if (inbound && inboundDate < asOf) throw new Error('Inbound availability precedes snapshot for ' + row.sku);
    if (!/^\d+(?:\.\d{1,6})?$/.test(row.daily_30d)) throw new Error('daily_30d needs up to six decimal places');
    const daily = number(row.daily_30d, 'daily_30d', { max: 1e6 });
    const scaledDemand = Math.round(daily * demandScale);
    const requiredFor = days => Math.ceil(scaledDemand * days / demandScale);
    const leadDays = number(row.lead_days, 'lead_days', { integer: true, max: 365 });
    const unitPrice = cents(row.unit_price, 'unit_price');
    const unitCost = cents(row.unit_cost, 'unit_cost');
    const daysOfInventory = daily ? round(onHand / daily, 1) : null;
    const daysBeforeInbound = inbound ? (inboundDate - asOf) / dayMs : Infinity;
    const existingCover = daily ? Math.floor(onHand * demandScale / scaledDemand) : Infinity;
    const stockoutDays = daily && daysBeforeInbound <= existingCover ? Math.floor((onHand + inbound) * demandScale / scaledDemand) : existingCover;
    const dueWithinLead = daysBeforeInbound <= leadDays ? inbound : 0;
    const reorderQty = Math.max(0, requiredFor(leadDays + 7) - onHand - dueWithinLead);
    const excessUnits = Math.max(0, onHand - requiredFor(90));
    return {
      sku: row.sku, title: row.title, location: row.location, asOf: row.as_of, onHand, inbound, leadDays, daily,
      demandValueCents: Math.round(daily * 30 * unitPrice), daysOfInventory,
      stockoutDate: Number.isFinite(stockoutDays) && stockoutDays <= 36500 ? isoDay(asOf + stockoutDays * dayMs) : null,
      risksStockout: stockoutDays <= leadDays, reorderQty, excessUnits, excessCostCents: excessUnits * unitCost,
    };
  });
  const asOf = rows[0].asOf;
  if (rows.some(row => row.asOf !== asOf)) throw new Error('Use one inventory snapshot date per run');
  rows.sort((a, b) => b.demandValueCents - a.demandValueCents || a.sku.localeCompare(b.sku, 'en'));
  const total = sum(rows, row => row.demandValueCents);
  let accumulated = 0;
  for (const row of rows) {
    row.abc = !row.demandValueCents ? 'C' : accumulated * 100 < total * 80 ? 'A' : accumulated * 100 < total * 95 ? 'B' : 'C';
    accumulated += row.demandValueCents;
  }
  const bands = Object.fromEntries(['A', 'B', 'C'].map(band => [band, rows.filter(row => row.abc === band).length]));
  const risk = rows.filter(row => row.risksStockout).sort((a, b) => a.stockoutDate.localeCompare(b.stockoutDate));
  const excess = rows.filter(row => row.excessUnits).sort((a, b) => b.excessCostCents - a.excessCostCents);
  const report = { currency: 'USD', asOf, skuCount: rows.length, bands, stockoutRiskCount: risk.length,
    reorderUnits: sum(rows, row => row.reorderQty), excessCapitalCents: sum(rows, row => row.excessCostCents), skus: rows };
  const csvKeys = ['sku', 'location', 'abc', 'onHand', 'inbound', 'daysOfInventory', 'stockoutDate', 'risksStockout', 'reorderQty', 'excessUnits', 'excessCostCents'];
  const title = 'Inventory & reorder plan';
  const distribution = Object.entries(bands).map(([band, count]) => ({
    band, count, share: pct(sum(rows.filter(row => row.abc === band), row => row.demandValueCents), total) ?? 0,
  }));
  const body = `<div class="first-screen">
    <header class="heading inventory-header">
      <div><span class="eyebrow">Inventory operations · Control tower</span><h1>${esc(title)}</h1></div>
      <div class="eyebrow snapshot">Snapshot ${asOf}<br>${rows.length} active SKUs</div>
    </header>
    ${cards([
      { label: 'SKUs assessed', value: rows.length, note: Object.entries(bands).map(([band, count]) => band + ': ' + count).join(' · ') },
      { label: 'Stockout risks', value: risk.length, note: 'Within supplier lead time' },
      { label: 'Recommended units', value: report.reorderUnits, note: 'Lead time + 7d buffer' },
      { label: 'Excess capital', value: money(report.excessCapitalCents), note: 'On hand > 90 days' },
    ])}
    <section class="abc">
      <div class="lineup"><h2 class="eyebrow">ABC demand value concentration</h2>
        <div class="abc-legend">${distribution.map(({ band, share, count }) => `<span class="band-${band}">${band} · ${share}% (${count} SKUs)</span>`).join('')}</div>
      </div>
      <div class="abc-strip" aria-hidden="true">${distribution.filter(item => item.share).map(({ band, share }) =>
        `<div class="band-${band}" style="flex:${share}">${band === 'A' && share >= 12 ? 'A · ' + share + '%' : ''}</div>`).join('')}</div>
    </section>
    <section class="watchlist">
      <header class="lineup"><h2 class="eyebrow">Stockout watchlist · Top ${Math.min(risk.length, 4)} priority SKUs</h2><span class="eyebrow">Runout vs. supplier lead time</span></header>
      ${risk.slice(0, 4).map(row => `<div class="risk-row">
        <span class="class-badge band-${row.abc}">${row.abc}</span>
        <div class="identity"><strong class="mono">${esc(row.sku)}</strong><span>${esc(row.title)}</span><small>${esc(row.location)} · ${row.onHand} on hand</small></div>
        <div class="coverage"><div class="lineup mono"><strong>${row.daysOfInventory?.toFixed(1) ?? '—'}d cover</strong><span>Lead ${row.leadDays}d</span></div>
          <div class="countdown-track" aria-hidden="true"><i style="width:${Math.min(100, row.daysOfInventory / Math.max(row.leadDays, 1) * 100)}%"></i></div>
        </div>
        <time class="runout mono" datetime="${row.stockoutDate}">${row.stockoutDate}</time>
        <strong class="restock mono">+${row.reorderQty} units</strong>
      </div>`).join('') || '<p>No projected stockouts within supplier lead times.</p>'}
    </section>
  </div>` + panel('Clearance candidates', 'Excess units valued at landed unit cost', table(['SKU', 'Location', 'Days on hand', 'Excess units', 'Capital', 'Suggested action'],
    excess.map(row => [row.sku, row.location, row.daysOfInventory ?? 'No sales', row.excessUnits, money(row.excessCostCents),
      row.abc === 'C' ? 'Test markdown or bundle' : 'Review transfer opportunities'])))
    + panel('Replenishment plan', 'Projected gaps account for confirmed arrivals', table(['SKU', 'Location', 'Class', 'On hand', 'Incoming', 'Runout', 'Reorder'],
      rows.map(row => [row.sku, row.location, row.abc, row.onHand, row.inbound, row.stockoutDate ?? '—', row.reorderQty])));
  const css = reportCss + `
body { background: #F7F7F5; color: #111113; --surface: #fff; --line: #E3E3DD; --muted: #656560; --risk: #DC2626; --accent: #0F766E; }
.first-screen { padding-top: 28px; }
.inventory-header { border-top: 1.5px solid #111113; min-height: 76px; }
.inventory-header h1 { font-size: 34px; }
.snapshot { text-align: right; line-height: 1.8; }
.metrics { grid-template-columns: repeat(4,minmax(0,1fr)); border-block: 1px solid var(--line); min-height: 98px; margin: 16px 0 20px; }
.metric { padding: 11px 20px; }
.metric + .metric { border-left: 1px solid var(--line); }
.metric > span { color: #52525B; font-size: 12px; }
.metric strong { font-size: 34px; }
.metric:nth-child(2) strong { color: var(--risk); }
.metric:nth-child(2) strong::after { content: ''; display: inline-block; width: 6px; height: 6px; background: currentColor; border-radius: 50%; margin: 0 0 7px 8px; }
.abc, .watchlist { background: white; border: 1px solid var(--line); border-radius: 6px; padding: 16px 20px; }
.abc { min-height: 88px; }
.abc .eyebrow, .watchlist h2 { color: #111113; }
.abc-legend { display: flex; flex-wrap: wrap; gap: 16px; font: 11px var(--font-mono); }
.band-A { --band: #111113; color: white; }
.band-B { --band: #6B7280; color: white; }
.band-C { --band: #D1D5DB; color: #111113; }
.abc-legend span { color: #52525B; }
.abc-legend span::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 6px; background: var(--band); }
.abc-strip { display: flex; gap: 2px; height: 18px; margin-top: 14px; border-radius: 3px; overflow: hidden; background: #F1F1ED; }
.abc-strip div { min-width: 0; overflow: hidden; background: var(--band); text-indent: 9px; font: 10px/18px var(--font-mono); }
.watchlist { margin-top: 18px; min-height: 420px; padding: 17px 20px 20px; }
.watchlist header { min-height: 44px; }
.risk-row { display: grid; grid-template-columns: 28px minmax(0,1fr) minmax(0,1.38fr) minmax(92px,.48fr) minmax(100px,.49fr); gap: 20px; align-items: center; min-height: 84px; border-top: 1px solid var(--line); }
.class-badge { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 4px; background: var(--band); font: 600 14px var(--font-mono); }
.identity > * { display: block; }
.identity strong { font-size: 15px; }
.identity span, .coverage span { color: #52525B; font-size: 13px; }
.identity small { color: var(--muted); font-size: 11px; }
.coverage strong { color: #B91C1C; }
.countdown-track { height: 8px; margin-top: 7px; background: #F1F1ED; border-radius: 2px; border-right: 1px dashed #111113; }
.countdown-track i { display: block; height: 100%; border-radius: 2px; background: var(--risk); }
.runout { justify-self: center; padding: 4px 8px; border: 1px solid #FECACA; border-radius: 5px; background: #FEF2F2; color: #B91C1C; font-size: 12px; }
.restock { justify-self: end; text-align: right; padding: 5px 10px; background: #F0FDFA; color: var(--accent); border-radius: 4px; font-size: 18px; font-weight: 600; }
@media (max-width: 700px) {
  .metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .metric { padding-inline: 10px; }
  .metric strong { font-size: 26px; }
  .risk-row { grid-template-columns: 28px 1fr auto; gap: 8px; padding: 12px 0; }
  .coverage { grid-column: 2/-1; grid-row: 2; }
  .runout { grid-column: 3; grid-row: 1; }
  .restock { grid-column: 3; font-size: 14px; }
  .abc .lineup { align-items: start; flex-direction: column; }
}
`;
  return { 'reorder-plan.csv': delimited(csvKeys, rows.map(row => csvKeys.map(key => row[key]))), 'report.json': report,
    'dashboard.html': page({ title, mode: 'canvas', body, css }) };
});
