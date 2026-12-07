#!/usr/bin/env node
// Dark Obsidian Luxury Shot — BYOK commercial photography generator + real-photo offline studio preview.

import { access, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runByokImage } from './lib/byok-image.mjs';
import {
  escapeHtml,
  injectProductMedia,
  parseKeyValuePair,
  parseRatiosList,
} from './lib/slot-builder.mjs';
import { resolveTheme, themeToCss } from './lib/theme-engine.mjs';

const SKILL_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SAMPLE_BEFORE_ASSET = join(SKILL_ROOT, 'assets', 'sample-before.webp');
const SAMPLE_AFTER_ASSET = join(SKILL_ROOT, 'assets', 'sample-after.webp');

const DEFAULT_PROMPT = [
  'Ultra-luxury low-key commercial still-life photograph of the exact product from the reference image standing centered on a honed black obsidian stone plinth with subtle satin reflection, framed against dark fractured matte volcanic basalt stone slabs in deep shadow.',
  'Dramatic dual-side studio rim lighting: a warm 2900K amber-gold edge kicker from the rear-right and a crisp 5600K cool silver contour strip from the rear-left cleanly separating the dark vessel silhouette from the deep charcoal-black studio backdrop.',
  'Controlled flagged front fill keeps the product label razor sharp and effortless to read, with subtle warm amber horizon glow and minimal out-of-focus golden dust motes in the distant background.',
  'Shot on 90mm f/5.6 commercial macro lens, museum-grade contrast, preserve 100% of original product geometry, material finish, and front label typography verbatim.',
].join(' ');

const DEFAULT_NEGATIVE =
  'distorted text, misspelled label, altered vessel shape, bright white background, cartoon flames, neon purple glow, plastic CGI render, cluttered props, hands, watermark, muddy washed-out blacks';

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function parseCoverSpec(value) {
  const match = String(value || '').trim().match(/^(\d{3,4})x(\d{3,4})$/i);
  if (!match) return { ratio: '16:10', width: 1200, height: 750 };
  return { ratio: '16:10', width: Number(match[1]), height: Number(match[2]) };
}

function parseArgs(argv) {
  const opts = {
    out: './out',
    ratios: ['1:1', '4:5'],
    cover: '1200x750',
    media: {},
    provider: 'gemini',
    model: '',
    prompt: DEFAULT_PROMPT,
    negativePrompt: DEFAULT_NEGATIVE,
    dryRun: false,
    offlineSample: '',
    force: false,
    theme: 'obsidian-luxury',
    accent: '#C79B59',
    set: {},
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') { opts.help = true; continue; }
    if (token === '--dry-run') { opts.dryRun = true; continue; }
    if (token === '--force') { opts.force = true; continue; }

    let flag = token;
    let inline;
    const eq = token.indexOf('=');
    if (token.startsWith('--') && eq > 2) {
      flag = token.slice(0, eq);
      inline = token.slice(eq + 1);
    }
    const next = () => {
      if (inline !== undefined) return inline;
      const val = argv[++i];
      if (val === undefined || val.startsWith('--')) throw new Error(`Missing value for ${flag}`);
      return val;
    };

    switch (flag) {
      case '--out': opts.out = next(); break;
      case '--ratios':
      case '--ratio': opts.ratios = next().split(',').map(v => v.trim()).filter(Boolean); break;
      case '--cover': opts.cover = next(); break;
      case '--media': {
        const [k, v] = parseKeyValuePair(next(), '--media');
        opts.media[k] = v;
        break;
      }
      case '--reference': opts.media.product = next(); break;
      case '--provider': opts.provider = next().toLowerCase(); break;
      case '--model': opts.model = next(); break;
      case '--prompt': opts.prompt = next(); break;
      case '--negative':
      case '--negative-prompt': opts.negativePrompt = next(); break;
      case '--offline-sample': opts.offlineSample = next(); break;
      case '--theme': opts.theme = next(); break;
      case '--accent': opts.accent = next(); break;
      case '--set': {
        const [k, v] = parseKeyValuePair(next(), '--set');
        opts.set[k] = v;
        break;
      }
      default:
        throw new Error(`Unknown option: ${token}`);
    }
  }

  opts.ratioSpecs = parseRatiosList(opts.ratios);
  opts.coverSpec = parseCoverSpec(opts.cover);
  return opts;
}

function buildPhotoHtml({ imageSrc, title, alt, spec, themeCss, bg = '#0B0C0F', objectPosition = 'center center' }) {
  const safeAttr = spec.safeZone ? ` data-safe-zone="${escapeHtml(spec.safeZone)}"` : '';
  return `<!doctype html>
<html lang="en" data-ratio="${escapeHtml(spec.ratio)}" data-canvas-width="${spec.width}" data-canvas-height="${spec.height}"${safeAttr}>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
${themeCss}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${spec.width}px; height: ${spec.height}px; overflow: hidden; background: ${bg}; }
.canvas { position: relative; width: ${spec.width}px; height: ${spec.height}px; overflow: hidden; background: ${bg}; }
.photo-shot {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: ${objectPosition};
  display: block;
}
</style>
</head>
<body data-ratio="${escapeHtml(spec.ratio)}"${safeAttr}>
  <main class="canvas" data-canvas="true" data-ratio="${escapeHtml(spec.ratio)}"${safeAttr}>
    <div data-guard-box="media-product" style="width:100%;height:100%;">
      <img class="photo-shot" src="${escapeHtml(imageSrc)}" alt="${escapeHtml(alt)}" data-media="product" />
    </div>
  </main>
</body>
</html>
`;
}

function buildWideCoverHtml({ imageSrc, title, alt, coverSpec, themeCss, bg = '#0B0C0F', heroHeightPct = 100 }) {
  const { width, height, ratio } = coverSpec;
  return `<!doctype html>
<html lang="en" data-ratio="${escapeHtml(ratio)}" data-canvas-width="${width}" data-canvas-height="${height}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
${themeCss}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: ${bg}; }
.canvas {
  position: relative;
  width: ${width}px;
  height: ${height}px;
  overflow: hidden;
  background: ${bg};
}
.ambient-extend {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  filter: blur(22px) brightness(0.92);
  transform: scaleX(1.06);
  display: block;
}
.hero-wrap {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.hero-shot {
  height: ${heroHeightPct}%;
  width: auto;
  display: block;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 13%, #000 87%, transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0%, #000 13%, #000 87%, transparent 100%);
}
</style>
</head>
<body data-ratio="${escapeHtml(ratio)}">
  <main class="canvas" data-canvas="true" data-ratio="${escapeHtml(ratio)}">
    <img class="ambient-extend" src="${escapeHtml(imageSrc)}" alt="" aria-hidden="true" />
    <div class="hero-wrap" data-guard-box="media-product">
      <img class="hero-shot" src="${escapeHtml(imageSrc)}" alt="${escapeHtml(alt)}" data-media="product" />
    </div>
  </main>
</body>
</html>
`;
}

function buildBeforeCutoutHtml({ productSrc, productAlt, spec }) {
  return `<!doctype html>
<html lang="en" data-ratio="${escapeHtml(spec.ratio)}" data-canvas-width="${spec.width}" data-canvas-height="${spec.height}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(productAlt)} — Original Product Photo</title>
<style>
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${spec.width}px; height: ${spec.height}px; overflow: hidden; background: #F7F7F7; }
.canvas {
  position: relative;
  width: ${spec.width}px;
  height: ${spec.height}px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #F7F7F7;
}
.product-img { width: 88%; height: 88%; object-fit: contain; display: block; }
</style>
</head>
<body>
  <main class="canvas" data-canvas="true">
    <img class="product-img" src="${escapeHtml(productSrc)}" alt="${escapeHtml(productAlt)}" data-media="product" />
  </main>
</body>
</html>
`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node scripts/create.mjs --media product=<path.png> [--provider gemini|openai|fal] [--ratios 1:1,4:5] [--dry-run] [--out ./out]');
    return;
  }
  if (!opts.media.product) {
    throw new Error('Missing required --media product=<path.png> or --reference <path.png>');
  }

  const outDir = resolve(process.cwd(), opts.out);
  await mkdir(outDir, { recursive: true });

  const resolvedTheme = resolveTheme({ theme: opts.theme, accent: opts.accent || undefined });
  const themeCss = themeToCss(resolvedTheme);
  const injected = await injectProductMedia({ media: opts.media, outDir });
  const productSrc = injected.product.src;
  const productAlt = opts.set.productName || 'Dark Obsidian Luxury Product Shot';

  const byokOutPath = join(outDir, opts.dryRun || opts.offlineSample ? 'byok-stage-reference.png' : 'studio-master.png');
  const byokReceiptPath = join(outDir, 'byok-receipt.json');
  const byokResult = await runByokImage({
    provider: opts.provider,
    model: opts.model,
    prompt: opts.prompt,
    negativePrompt: opts.negativePrompt,
    reference: injected.product.absPath,
    out: byokOutPath,
    receipt: byokReceiptPath,
    aspectRatio: opts.ratioSpecs[0]?.ratio || '1:1',
    size: '1024x1024',
    dryRun: opts.dryRun,
    offlineSample: opts.offlineSample,
    force: opts.force,
  });

  const isLive = byokResult.mode === 'live' || Boolean(opts.offlineSample);
  let afterSrc = isLive ? `./${opts.dryRun || opts.offlineSample ? 'byok-stage-reference.png' : 'studio-master.png'}` : '';
  let beforeSrc = '';

  if (!isLive) {
    if (!(await fileExists(SAMPLE_AFTER_ASSET)) || !(await fileExists(SAMPLE_BEFORE_ASSET))) {
      throw new Error('Missing bundled sample-before.webp / sample-after.webp photography assets');
    }
    await copyFile(SAMPLE_AFTER_ASSET, join(outDir, 'sample-after.webp'));
    await copyFile(SAMPLE_BEFORE_ASSET, join(outDir, 'sample-before.webp'));
    afterSrc = './sample-after.webp';
    beforeSrc = './sample-before.webp';
  }

  const outputs = [];
  for (let i = 0; i < opts.ratioSpecs.length; i++) {
    const spec = opts.ratioSpecs[i];
    const html = buildPhotoHtml({
      imageSrc: afterSrc,
      title: `${productAlt} (${spec.ratio})`,
      alt: productAlt,
      spec,
      themeCss,
      bg: '#0B0C0F',
    });
    const fileName = `index-${spec.slug}.html`;
    await writeFile(join(outDir, fileName), html, 'utf8');
    if (i === 0) {
      await writeFile(join(outDir, 'index.html'), html, 'utf8');
      const beforeHtml = beforeSrc
        ? buildPhotoHtml({
            imageSrc: beforeSrc,
            title: `${productAlt} — Original White-Background Photo`,
            alt: `${productAlt} original product photo`,
            spec,
            themeCss,
            bg: '#F7F7F7',
          })
        : buildBeforeCutoutHtml({ productSrc, productAlt, spec });
      await writeFile(join(outDir, 'before.html'), beforeHtml, 'utf8');
    }
    outputs.push({
      file: fileName,
      ratio: spec.ratio,
      width: spec.width,
      height: spec.height,
      safeZone: spec.safeZone,
    });
  }

  const coverHtml = buildWideCoverHtml({
    imageSrc: afterSrc,
    title: `${productAlt} — Cover (${opts.coverSpec.ratio})`,
    alt: productAlt,
    coverSpec: opts.coverSpec,
    themeCss,
    bg: '#0B0C0F',
    heroHeightPct: 100,
  });
  await writeFile(join(outDir, 'cover.html'), coverHtml, 'utf8');

  const promptPack = {
    schemaVersion: 1,
    skill: 'dark-obsidian-luxury-shot',
    provider: byokResult.provider,
    model: byokResult.model,
    mode: byokResult.mode,
    camera: { lens: '90mm macro', aperture: 'f/5.6', pitchDeg: 4 },
    lighting: { keyKelvin: 2900, coolRimKelvin: 5600, modifier: 'dual strip rim backlights + flagged front fill' },
    surface: 'Honed black obsidian stone plinth + fractured volcanic basalt monoliths + satin reflection',
    labelFidelityRules: [
      'Preserve 100% of original vessel silhouette, rim finish, and front label typography verbatim.',
      'Maintain clean warm/cool rim separation so matte black vessel edges never merge into dark backdrop.',
      'Keep flagged fill glare-free across the paper label so brand name remains effortless to read.',
    ],
    prompt: opts.prompt,
    negativePrompt: opts.negativePrompt,
  };

  await writeFile(join(outDir, 'prompt-pack.json'), JSON.stringify(promptPack, null, 2) + '\n', 'utf8');
  await writeFile(
    join(outDir, 'build-manifest.json'),
    JSON.stringify({
      skill: 'dark-obsidian-luxury-shot',
      mode: byokResult.mode,
      provider: byokResult.provider,
      media: { product: { src: productSrc, bytes: injected.product.bytes } },
      outputs,
      coverFile: 'cover.html',
      beforeFile: 'before.html',
      receipt: 'byok-receipt.json',
    }, null, 2) + '\n',
    'utf8',
  );

  console.log(`Generated dark-obsidian-luxury-shot (${byokResult.mode}) · ${outputs.length} ratio(s) + cover in ${outDir}`);
}

main().catch(err => {
  console.error('FAIL dark-obsidian-luxury-shot:', err.message);
  process.exitCode = 1;
});
