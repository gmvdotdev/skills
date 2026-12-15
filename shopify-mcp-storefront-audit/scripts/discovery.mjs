const crawlers = [
  ['OAI-SearchBot', 'ChatGPT search', 3],
  ['ChatGPT-User', 'User-requested OpenAI visits', 0],
  ['ClaudeBot', 'Anthropic training', 0],
  ['PerplexityBot', 'Perplexity search', 3],
  ['Google-Extended', 'Google AI content-use preference', 0],
  ['Claude-SearchBot', 'Claude search', 2],
];

function normalizePath(path) {
  return path.replace(/[^\x00-\x7F]/gu, character => [...Buffer.from(character)]
    .map(byte => '%' + byte.toString(16).toUpperCase()).join(''))
    .replace(/%([a-f\d]{2})/gi, (_, hex) => {
      const character = String.fromCharCode(Number.parseInt(hex, 16));
      return /[a-z0-9._~-]/i.test(character) ? character : '%' + hex.toUpperCase();
    });
}

function parseRobots(text) {
  const groups = Object.create(null);
  const sitemapUrls = new Set();
  let agents = [];
  let hasRules = false;
  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
    const match = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(line.split('#', 1)[0]);
    if (!match) continue;
    const [, field, value] = match;
    switch (field.toLowerCase()) {
      case 'user-agent': {
        if (!/^(?:\*|[a-z_-][a-z0-9_-]*)$/i.test(value)) break;
        if (hasRules) agents = [];
        const agent = value.toLowerCase();
        groups[agent] ??= [];
        if (!agents.includes(agent)) agents.push(agent);
        hasRules = false;
        break;
      }
      case 'allow':
      case 'disallow': {
        if (!agents.length) break;
        hasRules = true;
        if (!value.startsWith('/')) break;
        const allow = field.toLowerCase() === 'allow';
        const anchored = value.endsWith('$');
        const pattern = normalizePath(anchored ? value.slice(0, -1) : value);
        const pieces = pattern.split(/\*+/);
        const last = pieces.pop();
        const rule = { allow, value, anchored, prefix: pieces.shift(), middle: pieces, last,
          specificity: pattern.replaceAll('*', '').replace(/%[0-9A-F]{2}/g, '_').length };
        for (const agent of agents) groups[agent].push(rule);
        break;
      }
      case 'sitemap':
        if (URL.canParse(value)) sitemapUrls.add(new URL(value).href);
        break;
    }
  }
  return { groups, sitemapUrls: [...sitemapUrls] };
}

function matches(rule, path) {
  if (rule.prefix === undefined) return rule.anchored ? path === rule.last : path.startsWith(rule.last);
  if (!path.startsWith(rule.prefix)) return false;
  let position = rule.prefix.length;
  for (const segment of rule.middle) {
    const start = path.indexOf(segment, position);
    if (start === -1) return false;
    position = start + segment.length;
  }
  return rule.anchored
    ? path.endsWith(rule.last) && position <= path.length - rule.last.length
    : path.indexOf(rule.last, position) !== -1;
}

function permission(rules, path) {
  let selected;
  for (const rule of rules) {
    if (selected && (selected.specificity > rule.specificity ||
      (selected.specificity === rule.specificity && selected.allow))) continue;
    if (matches(rule, path)) selected = rule;
  }
  return {
    path,
    permission: selected && !selected.allow ? 'blocked' : 'allowed',
    matchingRule: selected ? (selected.allow ? 'Allow: ' : 'Disallow: ') + selected.value : null,
  };
}

function discoveryPaths(snapshot) {
  const paths = new Set(['/']);
  const products = snapshot.products.map(item => item.canonicalUrl);
  for (const url of [...products, ...Object.values(snapshot.policies)]) {
    if (url?.origin === snapshot.store.origin) paths.add(normalizePath(url.pathname + url.search));
  }
  if (!products.some(url => url?.origin === snapshot.store.origin)) paths.add('/products/');
  return [...paths];
}

function hasLlmsIndex(text, origin) {
  if (!text || !/^#\s+\S/.test(text.trimStart())) return false;
  return [...text.matchAll(/\[[^\]\r\n]+\]\((https?:\/\/[^\s)]+)\)/g)]
    .some(([, target]) => URL.canParse(target) && new URL(target).origin === origin);
}

export function discoveryEvidence(snapshot) {
  const { robotsTxt, sitemapUrl, llmsTxt, store } = snapshot;
  const parsed = robotsTxt === null ? null : parseRobots(robotsTxt);
  const paths = discoveryPaths(snapshot);
  const crawlerMatrix = crawlers.map(([agent, purpose, searchPoints]) => {
    const exact = parsed?.groups[agent.toLowerCase()];
    const source = !parsed ? 'missing' : exact ? 'named' : parsed.groups['*'] ? 'wildcard' : 'default';
    const rules = exact ?? parsed?.groups['*'] ?? [];
    const pathChecks = paths.map(path => parsed ? permission(rules, path) : {
      path, permission: 'unknown', matchingRule: null,
    });
    const blockedPaths = pathChecks.filter(check => check.permission === 'blocked').map(check => check.path);
    return {
      agent, purpose, searchPoints, source,
      status: !parsed ? 'unknown' : !blockedPaths.length ? 'allowed' : blockedPaths.length === paths.length ? 'blocked' : 'partial',
      blockedPaths, pathChecks,
    };
  });
  return {
    crawlerMatrix,
    robotsCaptured: parsed !== null,
    sitemapPresent: sitemapUrl?.href === store.origin + '/sitemap.xml',
    sitemapDeclared: parsed?.sitemapUrls.includes(store.origin + '/sitemap.xml') ?? false,
    llmsReady: hasLlmsIndex(llmsTxt, store.origin),
  };
}
