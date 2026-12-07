// Shared visual skill CLI arg parser, text/media slot builder, product stage CSS & multi-ratio HTML generator.
// Pure Node ESM with zero external dependencies.

import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { THEME_NAMES, resolveTheme, themeToCss } from './theme-engine.mjs';

export const RATIO_PRESETS = Object.freeze({
  '1:1': Object.freeze({ ratio: '1:1', slug: '1x1', width: 1080, height: 1080, label: 'Square 1:1', safeZone: null }),
  '4:5': Object.freeze({ ratio: '4:5', slug: '4x5', width: 1080, height: 1350, label: 'Portrait 4:5', safeZone: 'meta-4x5' }),
  '9:16': Object.freeze({ ratio: '9:16', slug: '9x16', width: 1080, height: 1920, label: 'Vertical 9:16', safeZone: 'tiktok-9x16' }),
  '16:9': Object.freeze({ ratio: '16:9', slug: '16x9', width: 1920, height: 1080, label: 'Landscape 16:9', safeZone: null }),
  '970x600': Object.freeze({ ratio: '970x600', slug: '970x600', width: 970, height: 600, label: 'Amazon A+ Standard (970x600)', safeZone: 'amazon-aplus' }),
  '1464x600': Object.freeze({ ratio: '1464x600', slug: '1464x600', width: 1464, height: 600, label: 'Amazon A+ Premium (1464x600)', safeZone: 'amazon-aplus' }),
  '2000x2000': Object.freeze({ ratio: '2000x2000', slug: '2000x2000', width: 2000, height: 2000, label: 'Amazon Main Zoom (2000x2000)', safeZone: null }),
});

const ALLOWED_MEDIA_EXTS = new Set(['.png', '.webp', '.jpg', '.jpeg', '.svg']);
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9_.-]+$/;

export function parseRatioSpec(raw) {
  const token = String(raw || '').trim();
  if (!token) throw new Error('Ratio cannot be empty');
  if (RATIO_PRESETS[token]) return { ...RATIO_PRESETS[token] };
  const custom = token.match(/^(\d{2,4})[xX×](\d{2,4})$/);
  if (custom) {
    const width = Number(custom[1]);
    const height = Number(custom[2]);
    if (width < 120 || height < 120 || width > 4096 || height > 4096) {
      throw new Error(`Custom ratio dimensions out of range (120-4096): ${token}`);
    }
    const slug = `${width}x${height}`;
    return { ratio: slug, slug, width, height, label: `Custom ${width}x${height}`, safeZone: null };
  }
  throw new Error(`Unsupported ratio "${token}". Use ${Object.keys(RATIO_PRESETS).join(', ')} or WxH.`);
}

export function parseRatiosList(raw) {
  const items = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const cleaned = items.map(item => String(item).trim()).filter(Boolean);
  if (!cleaned.length) throw new Error('At least one ratio is required');
  const seen = new Set();
  const specs = [];
  for (const token of cleaned) {
    const spec = parseRatioSpec(token);
    if (!seen.has(spec.slug)) {
      seen.add(spec.slug);
      specs.push(spec);
    }
  }
  return specs;
}

export function parseKeyValuePair(raw, flagName) {
  const idx = String(raw || '').indexOf('=');
  if (idx <= 0) throw new Error(`${flagName} expects key=value, got: ${raw}`);
  const key = raw.slice(0, idx).trim();
  const value = raw.slice(idx + 1);
  if (!SAFE_KEY_PATTERN.test(key)) throw new Error(`Invalid key "${key}" for ${flagName}`);
  return [key, value];
}

export function parseVisualArgs(argv, defaults = {}) {
  const opts = {
    out: defaults.out || './out',
    theme: defaults.theme || 'clinical-white',
    accent: defaults.accent || '',
    ratios: defaults.ratios || ['1:1'],
    data: defaults.data || '',
    set: { ...(defaults.set || {}) },
    media: { ...(defaults.media || {}) },
    autoFit: Boolean(defaults.autoFit ?? false),
    ratioMode: defaults.ratioMode || 'separate',
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      opts.help = true;
      continue;
    }
    if (token === '--auto-fit') {
      opts.autoFit = true;
      continue;
    }
    if (token === '--no-auto-fit') {
      opts.autoFit = false;
      continue;
    }

    let flag = token;
    let inlineValue;
    const eqIndex = token.indexOf('=');
    if (token.startsWith('--') && eqIndex > 2) {
      flag = token.slice(0, eqIndex);
      inlineValue = token.slice(eqIndex + 1);
    }

    const nextValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      const val = argv[++i];
      if (val === undefined || val.startsWith('--')) {
        throw new Error(`Missing value for ${flag}`);
      }
      return val;
    };

    switch (flag) {
      case '--out':
        opts.out = nextValue();
        break;
      case '--theme': {
        const val = nextValue();
        if (!THEME_NAMES.includes(val)) {
          throw new Error(`Unknown --theme "${val}". Available: ${THEME_NAMES.join(', ')}`);
        }
        opts.theme = val;
        break;
      }
      case '--accent':
        opts.accent = nextValue();
        break;
      case '--ratios':
      case '--ratio':
        opts.ratios = nextValue().split(',').map(v => v.trim()).filter(Boolean);
        break;
      case '--data':
        opts.data = nextValue();
        break;
      case '--set': {
        const [k, v] = parseKeyValuePair(nextValue(), '--set');
        opts.set[k] = v;
        break;
      }
      case '--media': {
        const [k, v] = parseKeyValuePair(nextValue(), '--media');
        opts.media[k] = v;
        break;
      }
      case '--ratio-mode': {
        const val = nextValue();
        if (!['separate', 'single'].includes(val)) {
          throw new Error(`Invalid --ratio-mode "${val}". Use "separate" or "single".`);
        }
        opts.ratioMode = val;
        break;
      }
      default:
        throw new Error(`Unknown CLI argument: ${token}`);
    }
  }

  opts.ratioSpecs = parseRatiosList(opts.ratios);
  return opts;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

export function renderStars(rating, { max = 5, showNumeric = false } = {}) {
  const numeric = Math.max(0, Math.min(max, Number(rating) || 0));
  const full = Math.floor(numeric);
  const frac = numeric - full;
  const hasHalf = frac >= 0.25 && frac < 0.75;
  const roundedFull = frac >= 0.75 ? full + 1 : full;
  const empty = Math.max(0, max - roundedFull - (hasHalf ? 1 : 0));

  const starSvg = (fillType) => {
    if (fillType === 'full') {
      return '<svg class="vsk-star vsk-star-full" viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" d="M10 1.4l2.62 5.31 5.86.85-4.24 4.13 1 5.84L10 14.77 4.76 17.53l1-5.84-4.24-4.13 5.86-.85L10 1.4z"/></svg>';
    }
    if (fillType === 'half') {
      return '<svg class="vsk-star vsk-star-half" viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" opacity="0.24" d="M10 1.4l2.62 5.31 5.86.85-4.24 4.13 1 5.84L10 14.77 4.76 17.53l1-5.84-4.24-4.13 5.86-.85L10 1.4z"/><path fill="currentColor" d="M10 1.4v13.37L4.76 17.53l1-5.84-4.24-4.13 5.86-.85L10 1.4z"/></svg>';
    }
    return '<svg class="vsk-star vsk-star-empty" viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true"><path fill="currentColor" opacity="0.22" d="M10 1.4l2.62 5.31 5.86.85-4.24 4.13 1 5.84L10 14.77 4.76 17.53l1-5.84-4.24-4.13 5.86-.85L10 1.4z"/></svg>';
  };

  const icons = [
    ...Array.from({ length: roundedFull }, () => starSvg('full')),
    ...(hasHalf ? [starSvg('half')] : []),
    ...Array.from({ length: empty }, () => starSvg('empty')),
  ].join('');
  const label = `${Number(numeric.toFixed(1))} out of ${max} stars`;
  const suffix = showNumeric ? `<span class="vsk-stars-value">${escapeHtml(numeric.toFixed(1))}</span>` : '';
  return `<span class="vsk-stars" role="img" aria-label="${escapeHtml(label)}">${icons}${suffix}</span>`;
}

export function formatSlotText(raw, options = {}) {
  const highlightClass = escapeHtml(options.highlightClass || 'vsk-highlight');
  const strikeClass = escapeHtml(options.strikeClass || 'vsk-strike');
  let html = escapeHtml(raw);
  // Highlight syntax: [[important phrase]]
  html = html.replace(/\[\[([^\]]+)\]\]/g, `<mark class="${highlightClass}">$1</mark>`);
  // Strike-through original price syntax: ~~$89~~
  html = html.replace(/~~([^~]+)~~/g, `<del class="${strikeClass}">$1</del>`);
  // Inline star rating token: {{stars:4.9}} or [stars:4.9]
  html = html.replace(/(?:\{\{stars:([0-5](?:\.\d)?)\}\}|\[stars:([0-5](?:\.\d)?)\])/g, (_, a, b) => renderStars(Number(a ?? b)));
  // Explicit line breaks when provided as \n
  html = html.replace(/\r?\n/g, '<br>');
  return html;
}

export function applyTextSlots(html, slots = {}, options = {}) {
  let output = String(html);
  const formattedMap = new Map();

  for (const [key, rawValue] of Object.entries(slots)) {
    if (rawValue === undefined || rawValue === null) continue;
    if (typeof rawValue === 'object') continue;
    const formatted = formatSlotText(String(rawValue), options);
    formattedMap.set(key, formatted);
  }

  // 1) Replace {{slotKey}} template placeholders.
  for (const [key, formatted] of formattedMap.entries()) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(`\\{\\{\\s*${escapedKey}\\s*\\}\\}`, 'g'), () => formatted);
  }

  // 2) Replace innerHTML of elements matching data-slot="slotKey".
  for (const [key, formatted] of formattedMap.entries()) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tagPattern = new RegExp(
      `(<([a-zA-Z][a-zA-Z0-9-]*)\\b[^>]*\\bdata-slot=["']${escapedKey}["'][^>]*>)([\\s\\S]*?)(<\\/\\2>)`,
      'g',
    );
    output = output.replace(tagPattern, (_, openTag, _tagName, _inner, closeTag) => `${openTag}${formatted}${closeTag}`);
  }

  return output;
}

function sanitizeAssetFilename(slotKey, sourcePath) {
  const ext = extname(sourcePath).toLowerCase();
  const base = basename(sourcePath, ext)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'asset';
  const cleanSlot = slotKey.toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
  return `${cleanSlot}-${base}${ext}`;
}

export async function injectProductMedia({ media = {}, outDir, cwd = process.cwd() }) {
  const userAssetsDir = join(resolve(outDir), 'assets', 'user');
  const injected = {};
  const entries = Object.entries(media).filter(([, value]) => Boolean(value));
  if (!entries.length) return injected;

  await mkdir(userAssetsDir, { recursive: true });

  for (const [slotKey, rawPath] of entries) {
    if (!SAFE_KEY_PATTERN.test(slotKey)) {
      throw new Error(`Invalid media slot key: ${slotKey}`);
    }
    const sourcePath = resolve(cwd, String(rawPath));
    const ext = extname(sourcePath).toLowerCase();
    if (!ALLOWED_MEDIA_EXTS.has(ext)) {
      throw new Error(`Unsupported media file extension "${ext}" for ${slotKey}. Allowed: ${[...ALLOWED_MEDIA_EXTS].join(', ')}`);
    }
    const stat = await lstat(sourcePath);
    if (!stat.isFile() || stat.size === 0) {
      throw new Error(`Media file for "${slotKey}" must be a nonempty regular file: ${sourcePath}`);
    }
    const fileName = sanitizeAssetFilename(slotKey, sourcePath);
    const destPath = join(userAssetsDir, fileName);
    await copyFile(sourcePath, destPath);
    injected[slotKey] = {
      slot: slotKey,
      src: `./assets/user/${fileName}`,
      absPath: destPath,
      fileName,
      ext,
      bytes: stat.size,
    };
  }
  return injected;
}

export const PRODUCT_STAGE_CSS = `
.vsk-highlight {
  background: var(--accent-soft, rgba(255, 210, 60, 0.25));
  color: var(--accent-text, var(--accent));
  padding: 0.04em 0.24em;
  border-radius: 0.2em;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.vsk-strike {
  opacity: 0.62;
  text-decoration: line-through;
  text-decoration-thickness: 1.5px;
}
.vsk-stars {
  display: inline-flex;
  align-items: center;
  gap: 0.14em;
  color: #F59E0B;
  vertical-align: -0.1em;
}
.vsk-stars-value {
  margin-left: 0.32em;
  font-weight: 700;
  color: var(--ink);
}
.vsk-product-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  isolation: isolate;
  overflow: visible;
}
.vsk-product-stage img {
  position: relative;
  z-index: 2;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 22px 28px var(--shadow-color, rgba(15, 23, 42, 0.18)))
          drop-shadow(0 6px 10px rgba(0, 0, 0, 0.12));
}
.vsk-product-stage[data-fit="cover"] {
  overflow: hidden;
}
.vsk-product-stage[data-fit="cover"] img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: none;
}
.vsk-product-stage[data-bg="white-multiply"] img {
  mix-blend-mode: multiply;
  filter: drop-shadow(0 14px 20px var(--shadow-color, rgba(15, 23, 42, 0.14)));
}
.vsk-product-stage[data-shadow="studio"]::after,
.vsk-product-stage[data-shadow="soft"]::after {
  content: "";
  position: absolute;
  z-index: 1;
  left: 50%;
  bottom: 2%;
  transform: translateX(-50%);
  width: 68%;
  height: 12%;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(
    ellipse at center,
    rgba(0, 0, 0, 0.34) 0%,
    rgba(0, 0, 0, 0.14) 44%,
    rgba(0, 0, 0, 0) 74%
  );
  filter: blur(8px);
}
.vsk-product-stage[data-shadow="studio"]::before {
  content: "";
  position: absolute;
  z-index: 1;
  left: 50%;
  bottom: 4.5%;
  transform: translateX(-50%);
  width: 44%;
  height: 4.5%;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(
    ellipse at center,
    rgba(0, 0, 0, 0.42) 0%,
    rgba(0, 0, 0, 0) 72%
  );
  filter: blur(2.5px);
}
.vsk-product-stage[data-shadow="none"]::before,
.vsk-product-stage[data-shadow="none"]::after {
  display: none;
}
`;

export function renderProductStage({
  src,
  alt = 'Product showcase',
  fit = 'contain',
  shadow = 'studio',
  whiteBlend = false,
  slotKey = 'product',
  className = '',
} = {}) {
  const attrs = [
    `class="vsk-product-stage${className ? ' ' + escapeHtml(className) : ''}"`,
    `data-fit="${escapeHtml(fit)}"`,
    `data-shadow="${escapeHtml(shadow)}"`,
    `data-guard-box="media-${escapeHtml(slotKey)}"`,
    whiteBlend ? 'data-bg="white-multiply"' : '',
  ].filter(Boolean).join(' ');
  return `<div ${attrs}><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" data-media="${escapeHtml(slotKey)}" /></div>`;
}

export function applyMediaSlots(html, injectedMedia = {}) {
  let output = String(html);
  for (const [key, info] of Object.entries(injectedMedia)) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Replace {{media.product}} or {{media_product}} placeholders
    output = output.replace(new RegExp(`\\{\\{\\s*media[._]${escapedKey}\\s*\\}\\}`, 'g'), () => escapeHtml(info.src));
    // Update src attribute on <img ... data-media="product" ...>
    output = output.replace(
      new RegExp(`(<img\\b[^>]*\\bdata-media=["']${escapedKey}["'][^>]*\\bsrc=["'])([^"']*)(["'][^>]*>)`, 'gi'),
      (_, pre, _old, post) => `${pre}${escapeHtml(info.src)}${post}`,
    );
    output = output.replace(
      new RegExp(`(<img\\b[^>]*\\bsrc=["'])([^"']*)(["'][^>]*\\bdata-media=["']${escapedKey}["'][^>]*>)`, 'gi'),
      (_, pre, _old, post) => `${pre}${escapeHtml(info.src)}${post}`,
    );
  }
  return output;
}

function injectHeadStyle(html, cssBlock) {
  const styleTag = `<style data-vsk-injected="true">\n${cssBlock}\n</style>`;
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${styleTag}\n</head>`);
  }
  return `${styleTag}\n${html}`;
}

function decorateRatioAttributes(html, ratioSpec, autoFit) {
  let out = html;
  const safeAttr = ratioSpec.safeZone ? ` data-safe-zone="${escapeHtml(ratioSpec.safeZone)}"` : '';
  const attrs = ` data-ratio="${escapeHtml(ratioSpec.ratio)}" data-canvas-width="${ratioSpec.width}" data-canvas-height="${ratioSpec.height}" data-auto-fit="${autoFit ? 'true' : 'false'}"${safeAttr}`;

  if (/<html\b[^>]*>/i.test(out)) {
    out = out.replace(/<html\b([^>]*)>/i, (_, existing) => {
      const cleaned = existing
        .replace(/\sdata-ratio="[^"]*"/gi, '')
        .replace(/\sdata-safe-zone="[^"]*"/gi, '')
        .replace(/\sdata-canvas-width="[^"]*"/gi, '')
        .replace(/\sdata-canvas-height="[^"]*"/gi, '')
        .replace(/\sdata-auto-fit="[^"]*"/gi, '');
      return `<html${cleaned}${attrs}>`;
    });
  }
  if (/<body\b[^>]*>/i.test(out)) {
    out = out.replace(/<body\b([^>]*)>/i, (_, existing) => {
      const cleaned = existing
        .replace(/\sdata-ratio="[^"]*"/gi, '')
        .replace(/\sdata-safe-zone="[^"]*"/gi, '');
      return `<body${cleaned} data-ratio="${escapeHtml(ratioSpec.ratio)}"${safeAttr}>`;
    });
  }
  return out;
}

function ratioCanvasCss(ratioSpec) {
  return `:root {\n  --canvas-width: ${ratioSpec.width}px;\n  --canvas-height: ${ratioSpec.height}px;\n  --canvas-ratio: "${ratioSpec.ratio}";\n}`;
}

export async function loadSlotData(dataPath, overrides = {}, cwd = process.cwd()) {
  let base = {};
  if (dataPath) {
    const abs = resolve(cwd, dataPath);
    const parsed = JSON.parse(await readFile(abs, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`--data JSON must be an object: ${dataPath}`);
    }
    base = parsed;
  }
  return { ...base, ...overrides };
}

export async function buildVisualArtifacts({
  templateHtml,
  outDir,
  theme = 'clinical-white',
  accent = '',
  ratios = ['1:1'],
  dataPath = '',
  set = {},
  media = {},
  autoFit = false,
  ratioMode = 'separate',
  cwd = process.cwd(),
}) {
  if (typeof templateHtml !== 'string' || !templateHtml.trim()) {
    throw new Error('templateHtml must be a nonempty HTML string');
  }

  const resolvedOut = resolve(cwd, outDir);
  await mkdir(resolvedOut, { recursive: true });

  const resolvedTheme = resolveTheme({ theme, accent: accent || undefined });
  const ratioSpecs = parseRatiosList(ratios);
  const slots = await loadSlotData(dataPath, set, cwd);
  const injectedMedia = await injectProductMedia({ media, outDir: resolvedOut, cwd });

  const baseCss = `${themeToCss(resolvedTheme)}\n${PRODUCT_STAGE_CSS}`;
  const filledTemplate = applyMediaSlots(applyTextSlots(templateHtml, slots), injectedMedia);

  const outputs = [];

  if (ratioMode === 'single') {
    const bodyMatch = filledTemplate.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const innerBody = bodyMatch ? bodyMatch[1] : filledTemplate;
    const frames = ratioSpecs.map(spec => {
      const safeAttr = spec.safeZone ? ` data-safe-zone="${escapeHtml(spec.safeZone)}"` : '';
      return `<section class="vsk-ratio-frame" data-canvas="true" data-ratio="${escapeHtml(spec.ratio)}"${safeAttr} style="width:${spec.width}px;height:${spec.height}px;--canvas-width:${spec.width}px;--canvas-height:${spec.height}px;">\n${innerBody}\n</section>`;
    }).join('\n');

    const singleCss = `${baseCss}\n.vsk-ratio-stack { display: flex; flex-direction: column; gap: 32px; align-items: flex-start; }\n.vsk-ratio-frame { position: relative; overflow: hidden; flex: 0 0 auto; }`;
    let doc = bodyMatch
      ? filledTemplate.replace(/<body\b[^>]*>[\s\S]*?<\/body>/i, `<body><div class="vsk-ratio-stack">${frames}</div></body>`)
      : `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><div class="vsk-ratio-stack">${frames}</div></body></html>`;
    doc = injectHeadStyle(decorateRatioAttributes(doc, ratioSpecs[0], autoFit), `${ratioCanvasCss(ratioSpecs[0])}\n${singleCss}`);
    const outPath = join(resolvedOut, 'index.html');
    await writeFile(outPath, doc, 'utf8');
    outputs.push({
      file: 'index.html',
      path: outPath,
      mode: 'single',
      ratios: ratioSpecs,
      ratio: ratioSpecs[0].ratio,
      width: ratioSpecs[0].width,
      height: ratioSpecs[0].height,
      safeZone: ratioSpecs[0].safeZone,
    });
  } else {
    for (let i = 0; i < ratioSpecs.length; i++) {
      const spec = ratioSpecs[i];
      const fullCss = `${ratioCanvasCss(spec)}\n${baseCss}`;
      const doc = injectHeadStyle(decorateRatioAttributes(filledTemplate, spec, autoFit), fullCss);
      const fileName = `index-${spec.slug}.html`;
      const outPath = join(resolvedOut, fileName);
      await writeFile(outPath, doc, 'utf8');
      outputs.push({
        file: fileName,
        path: outPath,
        ratio: spec.ratio,
        slug: spec.slug,
        label: spec.label,
        width: spec.width,
        height: spec.height,
        safeZone: spec.safeZone,
      });
      if (i === 0) {
        await writeFile(join(resolvedOut, 'index.html'), doc, 'utf8');
      }
    }
  }

  const manifest = {
    theme: {
      name: resolvedTheme.name,
      isDark: resolvedTheme.isDark,
      accent: resolvedTheme.palette.accent,
      contrast: resolvedTheme.contrast,
    },
    autoFit: Boolean(autoFit),
    ratioMode,
    ratios: ratioSpecs,
    media: Object.fromEntries(Object.entries(injectedMedia).map(([k, v]) => [k, { src: v.src, bytes: v.bytes }])),
    outputs: outputs.map(({ file, ratio, width, height, safeZone }) => ({ file, ratio, width, height, safeZone })),
  };
  const manifestPath = join(resolvedOut, 'build-manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  return {
    outDir: resolvedOut,
    theme: resolvedTheme,
    slots,
    media: injectedMedia,
    outputs,
    manifest,
    manifestPath,
  };
}
