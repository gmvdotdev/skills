import { lstat, readFile } from 'node:fs/promises';

export const list = (value) => (value == null ? [] : Array.isArray(value) ? value : [value]);
export const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
export const text = (value) =>
  typeof value === 'string' && !!value.trim() && !value.startsWith('TODO_REPLACE_');
export const typed = (node, type) =>
  list(node?.['@type']).some((t) => t === type || t === 'https://schema.org/' + type);
export const product = (node) => typed(node, 'Product') || typed(node, 'ProductGroup');

// Each search resumes after the last token. Skip comments and entire script
// bodies (including non-JSON scripts) before looking for another opening tag.
export function extract(html) {
  const blocks = [];
  const start = /<!--|<([a-z][\w:-]*)(?=[\s/>])/gi;
  const end = /<\/script\s*>/gi;
  const attr = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let tag;
  while ((tag = start.exec(html))) {
    if (!tag[1]) {
      const close = html.indexOf('-->', start.lastIndex);
      if (close < 0) break;
      start.lastIndex = close + 3;
      continue;
    }
    let i = start.lastIndex;
    let quote = '';
    for (; i < html.length; i++) {
      const ch = html[i];
      if (quote) {
        if (quote === ch) quote = '';
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '>') break;
    }
    const attributes = html.slice(start.lastIndex, i);
    start.lastIndex = i + 1;
    if (tag[1].toLowerCase() !== 'script') continue;
    end.lastIndex = i + 1;
    const close = end.exec(html);
    let type;
    for (const match of attributes.matchAll(attr)) {
      if (match[1].toLowerCase() === 'type') {
        type = match;
        break;
      }
    }
    if (type && /^application\/ld\+json(?:\s*;.*)?$/i.test((type[2] ?? type[3] ?? type[4] ?? '').trim())) {
      blocks.push(close ? html.slice(i + 1, close.index) : '');
    }
    if (!close) break;
    start.lastIndex = end.lastIndex;
  }
  return blocks;
}

function decode(blocks) {
  const nodes = [];
  let invalid = 0;
  function visit(node, context) {
    if (Array.isArray(node)) {
      for (const item of node) visit(item, context);
    } else if (object(node)) {
      const ctx = node['@context'] ?? context;
      if ('@graph' in node) visit(node['@graph'], ctx);
      if (!('@graph' in node) || node['@type']) nodes.push({ '@context': ctx, ...node });
    } else invalid++;
  }
  for (const block of blocks) {
    if (typeof block !== 'string') visit(block);
    else {
      let json;
      try {
        json = JSON.parse(block);
      } catch {
        invalid++;
        continue;
      }
      visit(json);
    }
  }
  return { nodes, invalid };
}

export function catalog(input) {
  const rows = list(input?.pages ?? input?.records ?? input);
  if (!rows.length || !rows.every(object)) throw new Error('Expected one or more page or node objects.');
  const pages = new Map();
  for (const row of rows) {
    const raw = row.jsonLd ?? row.jsonld ?? row.blocks ?? row;
    const { nodes, invalid } = decode(typeof row.html === 'string' ? extract(row.html) : list(raw));
    const primary = nodes.find(product);
    const url =
      [row.url, primary?.url, list(primary?.offers)[0]?.url].find(text) ?? 'Page ' + (pages.size + 1);
    if (!pages.has(url))
      pages.set(url, {
        url,
        nodes: [],
        invalid: 0,
        visiblePrice: row.visiblePrice,
        sku: row.sku,
        variants: row.variants,
      });
    const page = pages.get(url);
    page.visiblePrice ??= row.visiblePrice;
    page.invalid += invalid;
    for (const node of nodes) page.nodes.push(node);
  }
  return {
    store: text(input.store) ? input.store : 'Product catalog',
    defaults: input.defaults ?? {},
    pages: [...pages.values()],
  };
}

export async function readSnapshot(input) {
  const info = await lstat(input);
  if (!info.isFile() || info.size > 5 * 1024 * 1024) throw new Error('Use a regular file up to 5 MiB.');
  const source = (await readFile(input, 'utf8')).replace(/^\uFEFF/, '');
  return catalog(/\.html?$/i.test(input) ? { html: source } : JSON.parse(source));
}
