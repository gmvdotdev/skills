import { cents, currencyCode, day, esc, money, number, page, pct, run, sum, table } from './runtime.mjs';

function cutoffInZone(now, { timezone, cutoff, businessDays, closedDates }) {
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const wall = instant => {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  };
  const local = new Date(wall(now));
  const [hour, minute] = cutoff.split(':').map(Number);
  for (let offset = 0; offset < 366; offset++) {
    const target = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + offset, hour, minute);
    const slot = new Date(target);
    if (!businessDays.includes(slot.getUTCDay()) || closedDates.includes(slot.toISOString().slice(0, 10))) continue;
    let instant = target;
    for (let i = 0; i < 4; i++) instant += target - wall(instant);
    if (wall(instant) === target && instant > now) return instant;
  }
  return null;
}

const countdown = cutoffInZone.toString() + `
function mountCutoffs() {
  document.querySelectorAll('[data-dispatch]:not([data-ready])').forEach(root => {
    const timer = root.querySelector('[data-clock]');
    const caption = root.querySelector('[data-clock-caption]');
    try {
      const config = JSON.parse(root.dataset.dispatch);
      const fix = root.dataset.frozen === 'true';
      const snapshot = Date.parse(root.dataset.snapshot);
      const begin = performance.now();
      const update = () => {
        const now = Number.isFinite(snapshot) ? snapshot + (fix ? 0 : performance.now() - begin) : Date.now();
        const cutoff = cutoffInZone(now, config);
        if (cutoff === null) {
          timer.textContent = 'See delivery policy';
          caption.textContent = '';
          return;
        }
        const seconds = Math.floor((cutoff - now) / 1000);
        timer.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
          .map(value => String(value).padStart(2, '0')).join(':');
        caption.textContent = new Intl.DateTimeFormat('en-US', { timeZone: config.timezone, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(cutoff);
      };
      update();
      root.dataset.ready = 'true';
      if (!fix) {
        const interval = setInterval(() => {
          if (!root.isConnected) clearInterval(interval);
          else update();
        }, 1000);
      }
    } catch {
      timer.textContent = 'See delivery policy';
    }
  });
}
mountCutoffs();
document.addEventListener('shopify:section:load', mountCutoffs);
`;

function liquid(data, dispatch, threshold) {
  const country = data.countryCode ?? '';
  const schema = {
    name: 'Trust and shipping',
    enabled_on: { templates: ['cart', 'product'] },
    settings: [
      { type: 'text', id: 'market', label: 'Eligible market label', default: data.market },
      { type: 'number', id: 'threshold', label: 'Free shipping minimum', default: threshold / 100 },
      { type: 'text', id: 'returns', label: 'Returns promise', default: data.returns },
      { type: 'text', id: 'guarantee', label: 'Warranty promise', default: data.guarantee },
      { type: 'text', id: 'delivery', label: 'Delivery estimate', default: data.delivery },
      { type: 'checkbox', id: 'enabled', label: 'Show shipping progress and cutoff', default: false },
    ],
    presets: [{ name: 'Trust and shipping' }],
  };
  return `<section class="gmv-trust">
  <h2>Delivery and returns</h2>
  <ul><li>{{ section.settings.guarantee | escape }}</li><li>{{ section.settings.returns | escape }}</li><li>{{ section.settings.delivery | escape }}</li></ul>
  {% if section.settings.enabled and cart.currency.iso_code == '${data.currency}' and localization.country.iso_code == '${country}' and section.settings.threshold > 0 %}
    {% assign minimum = section.settings.threshold | times: 100 | round %}
    {% assign subtotal = cart.total_price %}
    {% assign remaining = minimum | minus: subtotal | at_least: 0 %}
    {% assign progress = subtotal | times: 100.0 | divided_by: minimum | at_most: 100 %}
    <p>{% if remaining > 0 %}{{ remaining | money }} to free shipping{% else %}Free-shipping minimum reached{% endif %} · {{ section.settings.market | escape }}</p>
    <progress aria-label="Free shipping progress" value="{{ progress }}" max="100">{{ progress }}%</progress>
    <p data-dispatch='${JSON.stringify(dispatch)}'>Time to order cutoff: <strong data-clock>See delivery policy</strong> <span data-clock-caption></span></p>
  {% endif %}
  <ul class="gmv-trust-payments" aria-label="Accepted payment methods">
    {% for type in shop.enabled_payment_types %}
      <li>{{ type | payment_type_svg_tag }}</li>
    {% endfor %}
  </ul>
</section>
{% stylesheet %}
  .gmv-trust{border:1px solid #dce2e0;border-radius:12px;padding:1rem;margin:1rem auto;max-width:42rem}
  .gmv-trust progress{width:100%;accent-color:#176b62}
  .gmv-trust-payments{list-style:none;display:flex;flex-wrap:wrap;gap:.4rem;padding:0}
{% endstylesheet %}
{% javascript %}
${countdown}
{% endjavascript %}
{% schema %}
${JSON.stringify(schema, null, 2).replaceAll('{%', '\\u007b%').replaceAll('{{', '\\u007b{')}
{% endschema %}
`;
}

await run(input => {
  const data = JSON.parse(input);
  const { timezone, cutoff, businessDays, closedDates } = data;
  if (!currencyCode(data.currency) || !data.brand || !data.market || !data.returns || !data.guarantee || !data.delivery
      || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(cutoff) || !Array.isArray(businessDays) || !businessDays.length
      || businessDays.some(value => !Number.isInteger(value) || value < 0 || value > 6) || !Array.isArray(closedDates)
      || !Array.isArray(data.payments) || !data.payments.length || data.payments.some(value => typeof value !== 'string' || !value.trim())) {
    throw new Error('Provide merchant policies, currency, payments and a valid cutoff schedule');
  }
  closedDates.forEach(value => day(value, 'closedDates'));
  new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  if (typeof timezone !== 'string' || !timezone.trim() || !Array.isArray(data.cart)) throw new Error('Provide timezone and cart');
  if (data.countryCode !== undefined && !/^[A-Z]{2}$/.test(data.countryCode)) throw new Error('countryCode must be a two-letter ISO code');
  const dispatch = { timezone, cutoff, businessDays, closedDates };
  const thresholdCents = cents(data.threshold, 'threshold');
  if (!thresholdCents) throw new Error('Free shipping threshold must be positive');
  const cart = data.cart.map(item => {
    if (!item.sku || !item.name) throw new Error('Cart items need SKU and name');
    return { ...item, totalCents: cents(item.price) * number(item.quantity, 'quantity', { integer: true, max: 1000 }) };
  });
  const shipping = subtotalCents => ({
    subtotalCents, remainingCents: Math.max(0, thresholdCents - subtotalCents),
    progressPct: Math.min(100, pct(subtotalCents, thresholdCents)), eligible: subtotalCents >= thresholdCents,
  });
  const cartResult = shipping(sum(cart, item => item.totalCents));
  const scenarios = (data.scenarios ?? []).map(item => {
    const result = shipping(cents(item.cartSubtotal, 'cartSubtotal'));
    return item.market === data.market ? { market: item.market, ...result }
      : { market: item.market, subtotalCents: result.subtotalCents, remainingCents: null, progressPct: null, eligible: false };
  });
  const instant = data.previewAt ? Date.parse(data.previewAt) : null;
  if (data.previewAt && !Number.isFinite(instant)) throw new Error('Invalid previewAt');
  const next = instant === null ? null : cutoffInZone(instant, dispatch);
  const format = value => money(value, data.currency);
  const scenarioHighlights = [
    scenarios.filter(row => row.remainingCents > 0).sort((a, b) => a.remainingCents - b.remainingCents)[0],
    scenarios.filter(row => row.eligible).sort((a, b) => a.subtotalCents - b.subtotalCents)[0],
    scenarios.find(row => row.remainingCents === null),
  ].filter(Boolean);
  const scenarioText = row => row.eligible ? 'Minimum reached' : row.remainingCents === null
    ? 'Outside eligible market' : format(row.remainingCents) + ' remaining';
  const productIcon = item => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">'
    + (/cover/i.test(item.name) ? '<path d="M4 10c1-4 5-6 8-6s7 2 8 6l-1 8-7 2-7-2zM4 10l8 4 8-4M12 14v6"/>'
      : '<path d="M6 5h12l1 13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM6 9h12M9 5V3h6v2M8 13h8v4H8z"/>') + '</svg>';
  const body = '<div class="cart-layout"><section class="cartbox"><h2>Your cart</h2>'
    + cart.map(item => '<div class="item"><div class="item-info"><span class="item-icon">' + productIcon(item) + '</span><span><strong>' + esc(item.name) + '</strong><small>Qty ' + item.quantity + ' · ' + esc(item.sku)
      + '</small></span></div><b>' + esc(format(item.totalCents)) + '</b></div>').join('')
    + '<div class="subtotal"><span>Subtotal</span><strong>' + esc(format(cartResult.subtotalCents)) + '</strong></div></section>'
    + '<section class="trustbox"><h2>Delivery &amp; returns</h2><div class="meter-label"><strong>'
    + esc(cartResult.eligible ? 'Free-shipping minimum reached' : format(cartResult.remainingCents) + ' to free shipping') + '</strong><span>' + esc(format(thresholdCents)) + ' minimum</span></div>'
    + '<progress aria-label="Free shipping progress" value="' + cartResult.progressPct + '" max="100"></progress><p class="market">' + esc(data.market) + '</p>'
    + '<div class="dispatch" data-dispatch="' + esc(JSON.stringify(dispatch)) + '" data-snapshot="' + esc(data.previewAt ?? '') + '" data-frozen="' + (data.previewFrozen === true) + '">'
    + '<div><strong>Next dispatch cutoff</strong><small data-clock-caption>See delivery policy</small></div><b data-clock aria-label="Time remaining">--:--:--</b></div>'
    + '<div class="promises">' + [data.guarantee, data.returns, data.delivery].map(text => '<span><i aria-hidden="true">✓</i>' + esc(text) + '</span>').join('')
    + '</div><div class="payments" aria-label="Accepted methods">' + data.payments.map(method => '<span>' + esc(method) + '</span>').join('') + '</div></section></div>'
    + (scenarios.length ? '<section class="scenario"><h2>Shipping scenarios</h2><div class="scenario-grid">'
      + scenarioHighlights.map(row => '<div class="' + (row.eligible ? 'reached' : row.remainingCents === null ? 'outside' : 'remaining') + '"><small>' + esc(row.market) + '</small><strong>' + esc(format(row.subtotalCents))
        + '</strong><span>' + esc(scenarioText(row)) + '</span></div>').join('') + '</div>'
      + '<details><summary>See all ' + scenarios.length + ' scenarios</summary>'
      + table(['Cart subtotal', 'Market', 'Status'], scenarios.map(row => [format(row.subtotalCents), row.market, scenarioText(row)]))
      + '</details></section>' : '');
  const css = `
body { background: #F8F8F2; color: #1D2B24; --accent: #254936; --line: #E1E5DE; --soft: #EDF2EC; }
.intro h1 { font-size: 40px; }
.cart-layout { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1.1fr); gap: 20px; }
.cartbox, .trustbox, .scenario { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 24px; }
.cart-layout h2, .scenario h2 { margin: 0 0 12px; font: 500 26px/1.15 var(--font-serif); letter-spacing: -.02em; }
.item, .subtotal, .meter-label, .dispatch, .item-info { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.item { border-bottom: 1px solid var(--line); padding: 14px 0; }
.item-icon { flex: 0 0 44px; height: 44px; border-radius: 6px; display: grid; place-items: center; background: #EEF2EC; color: var(--accent); }
.item-icon svg { width: 23px; height: 23px; }
.item b { flex-shrink: 0; }
.item small, .dispatch small { display: block; color: var(--muted); font-size: 11px; }
.subtotal { margin-top: 10px; padding-top: 10px; }
.subtotal strong { font-size: 22px; }
.meter-label span, .market { color: var(--muted); font-size: 11px; }
.market { margin: 0 0 14px; }
progress { display: block; width: 100%; height: 8px; border: 0; border-radius: 99px; background: var(--soft); accent-color: var(--accent); margin: 9px 0; }
progress::-webkit-progress-bar { background: var(--soft); border-radius: 99px; }
progress::-webkit-progress-value { background: var(--accent); border-radius: 99px; }
.dispatch { padding: 13px 15px; background: var(--soft); border: 1px solid #DEE7DF; border-radius: 9px; }
.dispatch strong::before { content: ''; display: inline-block; width: 6px; height: 6px; margin: 0 6px 2px 0; border-radius: 50%; background: #478361; box-shadow: 0 0 0 3px #D9E6DA; }
.dispatch b { font: 600 24px/1.1 var(--font-mono); letter-spacing: .02em; color: var(--accent); white-space: nowrap; }
.promises, .payments { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 15px; }
.promises span, .payments span { display: inline-flex; align-items: center; padding: 3px 8px; border: 1px solid var(--line); font-size: 11px; font-weight: 600; }
.promises span { border-radius: 99px; background: #FAFAF6; }
.promises i { color: var(--accent); margin-right: 5px; font-style: normal; }
.payments { border-top: 1px solid var(--line); padding-top: 12px; }
.payments span { background: #F6F7F3; border-radius: 5px; min-height: 26px; letter-spacing: .02em; }
.scenario { margin-top: 20px; background: #F4F4EC; }
.scenario-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; margin: 0 0 10px; }
.scenario-grid > div { display: grid; gap: 4px; position: relative; padding: 12px 13px 12px 26px; background: #fff; border: 1px solid var(--line); border-radius: 9px; }
.scenario-grid > div::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #8C9189; position: absolute; left: 12px; top: 18px; }
.scenario-grid .remaining::before { background: #AD6C20; }
.scenario-grid .reached::before { background: #378052; }
.scenario-grid small, .scenario-grid span { font-size: 11px; color: var(--muted); }
.scenario-grid strong { font-size: 20px; line-height: 1.2; font-weight: 600; }
.scenario summary { cursor: pointer; font-size: 12px; font-weight: 600; }
.scenario .table-wrap { margin-top: 7px; }
@media screen and (min-width: 901px) { .cart-layout { min-height: 348px; } .scenario { min-height: 205px; } }
@media (max-width: 700px) {
  .intro h1 { font-size: 34px; margin-bottom: 4px; }
  .intro p { font-size: 11.5px; }
  .cart-layout { grid-template-columns: 1fr; gap: 10px; }
  .cartbox, .trustbox, .scenario { padding: 12px; border-radius: 12px; }
  .cart-layout h2, .scenario h2 { font-size: 21px; margin-bottom: 6px; }
  .item { padding: 6px 0; }
  .item-icon { flex-basis: 34px; height: 34px; }
  .item-icon svg { width: 19px; height: 19px; }
  .subtotal { margin-top: 0; padding-top: 5px; }
  .subtotal strong { font-size: 19px; }
  .market { margin-bottom: 6px; }
  .dispatch { padding: 7px 9px; }
  .dispatch b { font-size: 21px; }
  .promises, .payments { margin-top: 7px; gap: 4px; }
  .payments { padding-top: 6px; }
  .scenario { margin-top: 10px; }
  .scenario-grid { gap: 5px; }
  .scenario-grid > div { padding: 6px; gap: 2px; }
  .scenario-grid > div::before { position: static; }
  .scenario-grid small, .scenario-grid span { font-size: 9.5px; }
  .scenario-grid strong { font-size: 15px; }
}
`;
  return {
    'trust-urgency-strip.liquid': liquid(data, dispatch, thresholdCents),
    'shipping-policy.json': { currency: data.currency, market: data.market, countryCode: data.countryCode ?? null, thresholdCents, ...dispatch,
      cart: cartResult, nextCutoffAt: next === null ? null : new Date(next).toISOString(), scenarios },
    'preview.html': page({ title: 'Cart & shipping', description: 'Shipping progress, order cutoff and the policies customers need before paying.',
      workspace: data.brand, source: data.market, body, css, script: countdown }),
  };
});
