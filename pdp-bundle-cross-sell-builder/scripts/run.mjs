import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { cents, currencyCode, esc, js, money, number, page, run, sum } from './runtime.mjs';

const storefrontScript = `
document.querySelectorAll('[data-bundle]').forEach(root => {
  const base = Number(root.dataset.base);
  const tiers = JSON.parse(root.dataset.tiers);
  const format = new Intl.NumberFormat('en-US', { style: 'currency', currency: root.dataset.currency });
  const choices = [...root.querySelectorAll('input[data-price]')];
  const update = () => {
    const selection = choices.filter(input => input.checked);
    const subtotal = selection.reduce((total, input) => total + Number(input.dataset.price), base);
    const tier = tiers.filter(tier => tier.addOns <= selection.length).at(-1)?.discountPct ?? 0;
    const savings = Math.round(subtotal * tier / 100);
    root.querySelector('[data-total]').textContent = format.format((subtotal - savings) / 100);
    root.querySelector('[data-original]').textContent = savings ? format.format(subtotal / 100) : '';
    root.querySelector('[data-saving]').textContent = savings ? 'Save ' + format.format(savings / 100) + ' · ' + tier + '%' : 'Select an extra';
  };
  choices.forEach(choice => choice.addEventListener('change', update));
  update();
});
`;

function section(tiers, accent) {
  const schema = {
    name: 'Bundle cross-sell', enabled_on: { templates: ['product'] }, settings: [
      { type: 'text', id: 'heading', label: 'Heading', default: 'Build your kit' },
      { type: 'color', id: 'accent', label: 'Accent color', default: accent },
    ], blocks: [{ type: 'extra', name: 'Complementary product', limit: 3, settings: [{ type: 'product', id: 'product', label: 'Product' }] }],
    presets: [{ name: 'Bundle cross-sell' }],
  };
  return `{% assign main_variant = product.selected_or_first_available_variant %}
{% if main_variant != blank %}
  <section class="gmv-bundle" style="--bundle-accent: {{ section.settings.accent }};" data-bundle
    data-base="{{ main_variant.price }}" data-currency="{{ cart.currency.iso_code | default: shop.currency | escape }}"
    data-tiers=' ${JSON.stringify(tiers)} '>
    <h2>{{ section.settings.heading | escape }}</h2>
    <p>{{ product.title | escape }} · {{ main_variant.price | money }}</p>
    {% for block in section.blocks %}
      {% assign extra = block.settings.product %}
      {% assign variant = extra.selected_or_first_available_variant %}
      {% if extra != blank and variant.available and extra.id != product.id %}
        <div class="gmv-bundle-row" {{ block.shopify_attributes }}>
          <label><input type="checkbox" data-price="{{ variant.price }}"> {{ extra.title | escape }} · {{ variant.price | money }}</label>
          <a href="{{ extra.url | escape }}">View product</a>
        </div>
      {% endif %}
    {% endfor %}
    <p aria-live="polite"><strong>Estimated bundle total <span data-total>{{ main_variant.price | money }}</span></strong> <s data-original></s> <span data-saving></span></p>
    <small>Configure matching discounts separately and confirm eligibility at checkout.</small>
  </section>
{% endif %}
{% stylesheet %}
  .gmv-bundle{max-width:42rem;margin:1rem auto;padding:1.2rem;border:1px solid var(--bundle-accent);border-radius:.7rem}
  .gmv-bundle-row{display:flex;justify-content:space-between;gap:1rem;padding:.55rem 0}
  .gmv-bundle a{color:var(--bundle-accent)}
{% endstylesheet %}
{% javascript %}
${storefrontScript}
{% endjavascript %}
{% schema %}
${JSON.stringify(schema, null, 2)}
{% endschema %}
`;
}

await run(async (input, inputPath) => {
  const data = JSON.parse(input);
  if (!currencyCode(data.currency) || !/^#[0-9a-f]{6}$/i.test(data.accent) || !data.brand || !data.title || !data.description) {
    throw new Error('Provide brand, copy, ISO currency and hex accent');
  }
  const products = [data.main, ...(data.addOns ?? [])].map(product => {
    if (!product?.sku || !product.color || !product.title) throw new Error('Each selected product needs a SKU, title and color');
    return { ...product, priceCents: cents(product.price) };
  });
  if (products.length < 3 || products.length > 4 || new Set(products.map(product => product.sku)).size !== products.length) {
    throw new Error('Choose one main product and two or three distinct add-ons');
  }
  if (data.tiers?.length !== products.length - 1) throw new Error('Provide one tier per supported add-on count');
  const tiers = data.tiers.map(({ addOns, discountPct }, index) => {
    if (addOns !== index + 1) throw new Error('Tiers must be in ascending add-on count');
    return { addOns, discountPct: number(discountPct, 'discountPct', { max: 100 }) };
  });
  if (tiers.some((tier, index) => index && tier.discountPct < tiers[index - 1].discountPct)) throw new Error('Discount tiers must be nondecreasing');
  const [main, ...addOns] = products;
  const packages = Array.from({ length: 2 ** addOns.length }, (_, mask) => {
    const selected = addOns.filter((_, i) => mask & (1 << i));
    const subtotalCents = main.priceCents + sum(selected, product => product.priceCents);
    const discountPct = tiers[selected.length - 1]?.discountPct ?? 0;
    const savingsCents = Math.round(subtotalCents * discountPct / 100);
    return { addOns: selected.map(product => product.sku), subtotalCents, discountPct, savingsCents, totalCents: subtotalCents - savingsCents };
  });
  let photo = '';
  if (data.image) {
    if (data.image !== basename(data.image) || !/\.(?:jpe?g|webp|png)$/i.test(data.image)) throw new Error('Image must be a PNG, JPEG or WebP next to the input');
    const mime = /\.png$/i.test(data.image) ? 'png' : /\.webp$/i.test(data.image) ? 'webp' : 'jpeg';
    photo = '<img width="1100" height="733" alt="' + esc(data.imageAlt ?? main.title + ' with complementary gear') + '" src="data:image/' + mime + ';base64,'
      + (await readFile(resolve(dirname(inputPath), data.image))).toString('base64') + '">';
  }
  const selected = packages[3];
  const format = value => money(value, data.currency);
  const body = '<div class="product-layout"><div class="product-image">' + photo + '<div class="photo-note">'
    + esc(main.title + ' / ' + main.color) + '</div></div><section class="kit" data-bundle data-base="' + main.priceCents
    + '" data-currency="' + esc(data.currency) + '" data-tiers="' + esc(JSON.stringify(tiers)) + '"><h2>Build your kit</h2><p class="muted">Choose the extras that work for your trip.</p>'
    + addOns.map((product, index) => '<label class="option"><input type="checkbox" data-price="' + product.priceCents + '"' + (index < 2 ? ' checked' : '')
      + '><span><strong>' + esc(product.title) + '</strong><small>' + esc(product.color) + '</small></span><b>' + esc(format(product.priceCents)) + '</b></label>').join('')
    + '<div class="total" aria-live="polite"><div><small>Estimated kit total</small><strong data-total>' + esc(format(selected.totalCents))
    + '</strong> <s data-original>' + esc(format(selected.subtotalCents)) + '</s></div><span data-saving>Save ' + esc(format(selected.savingsCents))
    + '</span></div><details><summary>See discount tiers</summary><p>' + tiers.map(tier => tier.addOns + ' add-on' + (tier.addOns === 1 ? '' : 's') + ' · ' + tier.discountPct + '%').join(' / ')
    + '</p></details></section></div>';
  const css = 'body{--accent:' + data.accent + ';--soft:#e9eee8;--line:#e1e5de;background:#f8f8f2;color:#1d2b24}'
    + '.intro h1{font-family:Georgia,serif;font-weight:500;letter-spacing:-.045em}.product-layout{display:grid;grid-template-columns:1.53fr 1fr;gap:24px;align-items:start}.product-image,.kit{overflow:hidden;border-radius:16px;border:1px solid var(--line);background:white}.product-image img{display:block;width:100%;height:auto;aspect-ratio:1.53;object-fit:cover}.photo-note{padding:10px 16px;color:var(--muted);font-size:12px}.kit{padding:22px}.kit h2{font-size:25px;line-height:1;margin:0 0 5px;letter-spacing:-.04em}.kit p{margin:0 0 12px}.option{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;border-bottom:1px solid var(--line);padding:10px 0;cursor:pointer}.option input{accent-color:var(--accent);width:16px;height:16px;margin:0}.option small,.total small{display:block;color:var(--muted);font-size:11px}.total{margin:13px 0 8px;background:var(--soft);padding:10px 12px;border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:6px}.total strong{font-size:23px;letter-spacing:-.045em}.total s{font-size:12px;color:var(--muted)}[data-saving]{color:var(--accent);font-weight:800;font-size:11px;text-align:right}summary{cursor:pointer;font-size:12px}.kit details p{font-size:11px;margin:6px 0 0}@media(max-width:700px){.product-layout{display:block}.product-image{margin-bottom:10px}.product-image img{height:213px;object-position:55% 50%}.kit{padding:14px}.option{padding:7px 0}.intro p{font-size:12px}.photo-note{padding:5px 11px}}';
  return {
    'bundle-cross-sell.liquid': section(tiers, data.accent),
    'bundle-pricing.json': { currency: data.currency, mainSku: main.sku, catalogProducts: data.catalog?.length ?? products.length, tiers, packages, featured: selected },
    'preview.html': page({ title: data.title, description: data.description, workspace: data.brand, source: 'Product preview · ' + data.currency, body,
      css: css + '@media screen and (min-width:1100px){.product-image img{height:536px}}', script: storefrontScript }),
  };
});
