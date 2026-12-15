const dictionary = () => Object.create(null);
const nameChar = /[A-Za-z0-9_.:-]/;
const space = /[\t\n\f\r ]/;
const rawTags = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'noscript']);
const entities = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });
const buyLabel = /^(?:(?:add to (?:bag|basket|cart)|buy(?: now)?)\b|pre[ -]?order\b)/i;

function decode(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,5});/gi, (whole, key) => {
    if (key[0] !== '#') return Object.hasOwn(entities, key) ? entities[key] : whole;
    const hex = key[1].toLowerCase() === 'x';
    const code = parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : '\uFFFD';
  });
}

function readTag(html, start) {
  let pos = start + 1;
  const closing = html[pos] === '/';
  if (closing) pos++;
  if (!/[a-z]/i.test(html[pos] ?? '')) return null;
  const tagStart = pos;
  while (pos < html.length && nameChar.test(html[pos])) pos++;
  const name = html.slice(tagStart, pos).toLowerCase();
  const attrs = dictionary();
  while (pos < html.length) {
    while (pos < html.length && space.test(html[pos])) pos++;
    if (html[pos] === '>') return { name, attrs, closing, end: pos + 1 };
    if (html[pos] === '<') return { end: pos };
    const keyStart = pos;
    while (pos < html.length && !/[\s=/<>]/.test(html[pos])) pos++;
    if (keyStart === pos) { pos++; continue; }
    const key = html.slice(keyStart, pos).toLowerCase();
    while (pos < html.length && space.test(html[pos])) pos++;
    let value = '';
    if (html[pos] === '=') {
      pos++;
      while (pos < html.length && space.test(html[pos])) pos++;
      const quote = html[pos] === '"' || html[pos] === "'" ? html[pos++] : null;
      const valueStart = pos;
      while (pos < html.length && (quote ? html[pos] !== quote : !/[\s<>]/.test(html[pos]))) pos++;
      value = decode(html.slice(valueStart, pos));
      if (quote && html[pos] === quote) pos++;
    }
    if (!Object.hasOwn(attrs, key)) attrs[key] = value;
  }
  return { end: pos };
}

function rawEnd(html, start, name) {
  let pos = start;
  while ((pos = html.indexOf('</', pos)) !== -1) {
    const after = pos + 2 + name.length;
    if (html.slice(pos + 2, after).toLowerCase() === name && /[\s/>]/.test(html[after] ?? '')) return pos;
    pos += 2;
  }
  return html.length;
}

function absoluteUrl(value, base) {
  try {
    const address = new URL(value, base);
    return ['https:', 'http:'].includes(address.protocol) ? address : null;
  } catch {
    return null;
  }
}

function markedValue(attrs) {
  const value = attrs['data-pdp-value'];
  if (value === undefined || value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d{1,12}(?:\.\d{1,6})?$/.test(value)) return Number(value);
  return undefined;
}

export function extractHtml(html) {
  const inferred = dictionary();
  const explicit = dictionary();
  const product = dictionary();
  const scriptSources = [];
  const preloads = new Set();
  const galleryTypes = new Set(['hero', 'lifestyle', 'scale', 'detail', 'video']);
  let localOrigin;
  let title = '';
  let cta = '';
  let genericCta = '';
  let capture;
  let heroSrc;
  let galleryImages = 0;
  let lazyImages = 0;
  let priceCurrency;
  let templateDepth = 0;

  function captureText(chunk) {
    if (capture && capture.text.length < 240) capture.text += chunk.slice(0, 240 - capture.text.length);
  }

  function closeCapture(name) {
    if (capture?.name !== name) return;
    const label = decode(capture.text).replace(/\s+/g, ' ').trim();
    if (capture.type === 'headline') product.headline ??= label || undefined;
    if (capture.type === 'cta') cta ||= label;
    if (capture.type === 'button' && buyLabel.test(label)) genericCta ||= label;
    capture = undefined;
  }

  for (let pos = 0; pos < html.length;) {
    const start = html.indexOf('<', pos);
    if (start === -1) break;
    if (capture && !templateDepth) captureText(html.slice(pos, Math.min(start, pos + 240)));
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      pos = end === -1 ? html.length : end + 3;
      continue;
    }
    const tag = readTag(html, start);
    pos = tag?.end ?? start + 1;
    if (!tag?.name) continue;
    const { name, attrs, closing } = tag;
    if (name === 'template') {
      templateDepth = Math.max(0, templateDepth + (closing ? -1 : 1));
      continue;
    }
    if (closing) {
      if (!templateDepth) closeCapture(name);
      continue;
    }
    if (rawTags.has(name)) {
      const end = rawEnd(html, pos, name);
      if (!templateDepth && name === 'title') title ||= decode(html.slice(pos, Math.min(end, pos + 240))).trim();
      if (!templateDepth && name === 'script' && attrs.src) scriptSources.push(attrs.src);
      pos = end;
      continue;
    }
    if (templateDepth) continue;

    const signal = attrs['data-pdp-signal'];
    const value = markedValue(attrs);
    if (signal && value !== undefined && !Object.hasOwn(explicit, signal)) explicit[signal] = value;
    if (name === 'h1' && !capture && !product.headline) capture = { name, type: 'headline', text: '' };
    const markedCta = ['a', 'button'].includes(name) && attrs['data-pdp-cta'] === 'buy';
    if (!capture && !cta && (markedCta || (name === 'button' && !genericCta && !Object.hasOwn(attrs, 'hidden')))) {
      capture = { name, type: markedCta ? 'cta' : 'button', text: attrs['aria-label']?.slice(0, 240) ?? '' };
      if (capture.text) closeCapture(name);
    }
    if (name === 'meta' && attrs.content) {
      const property = attrs.property ?? attrs.itemprop;
      if (property === 'og:title') product.name ??= attrs.content.slice(0, 240);
      if (property === 'og:url') localOrigin ??= absoluteUrl(attrs.content)?.origin;
      if (['product:price:amount', 'price'].includes(property) && /^\d{1,15}(?:\.\d{1,2})?$/.test(attrs.content)) {
        product.priceUsd ??= attrs.content;
      }
      if (['product:price:currency', 'priceCurrency'].includes(property)) priceCurrency ??= attrs.content.toUpperCase();
    }
    if (name === 'link') {
      if (attrs.rel === 'canonical' && attrs.href) localOrigin ??= absoluteUrl(attrs.href)?.origin;
      if (attrs.rel === 'preload' && attrs.as === 'image' && attrs.href) preloads.add(attrs.href);
    }
    if (['img', 'video'].includes(name)) {
      const type = attrs['data-pdp-gallery'];
      if (galleryTypes.has(type)) inferred[`gallery-${type}`] = true;
      if (type === 'hero' && attrs.src) heroSrc ??= attrs.src;
      if (name === 'img' && Object.hasOwn(attrs, 'data-pdp-below-fold')) {
        galleryImages++;
        if (attrs.loading === 'lazy') lazyImages++;
      }
    }
  }
  if (priceCurrency !== undefined && priceCurrency !== 'USD') delete product.priceUsd;
  product.name ??= product.headline ?? (title || undefined);
  if (cta || genericCta) {
    product.ctaLabel = cta || genericCta;
    inferred['primary-cta'] = buyLabel.test(product.ctaLabel);
  }
  if (heroSrc) inferred['hero-preload'] = preloads.has(heroSrc);
  if (galleryImages > 0) inferred['gallery-lazy'] = galleryImages === lazyImages;
  if (localOrigin) {
    inferred['third-party-scripts'] = scriptSources.reduce((count, src) => {
      const url = absoluteUrl(src, localOrigin);
      return count + Number(Boolean(url && url.origin !== localOrigin));
    }, 0);
  }
  return { product, signals: Object.assign(inferred, explicit) };
}
