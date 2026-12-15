#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildVisualArtifacts, loadSlotData, parseVisualArgs } from './lib/slot-builder.mjs';
import { renderAds } from './render.mjs';

const reference = file => readFile(new URL('../references/' + file, import.meta.url), 'utf8');
const themes = JSON.parse(await reference('themes.json'));
const defaults = JSON.parse(await reference('defaults.json'));
const sizes = ['1:1', '4:5', '9:16', '1200x750'];

const usage = `Usage: node scripts/create.mjs --product <photo.png> [options]
  --product <path>    Local photo, also accepted as --media product=<path>
  --theme <name>      ${Object.keys(themes).join(', ')}
  --accent <hex>      Brand color such as "#14636B"
  --ratios <list>     Comma-separated sizes (default 1:1,4:5,9:16,16:10)
  --out <dir>         Save previews here and images in renders/ (default ./out)
  --data <file>       Read copy from a local JSON file
  --set key=value     Repeat to change ${Object.keys(defaults).join(', ')}
  --help              Show this guide`;

// Translate the five store-facing names before the shared parser checks its presets.
function options(argv) {
  let theme = themes['nordic-clinical'];
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    const match = argv[i].match(/^--(theme|product|ratios?)(?:=(.*))?$/);
    if (!match) {
      args.push(argv[i]);
      continue;
    }
    const flag = match[1];
    const value = match[2] ?? argv[++i];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for --${flag}`);
    if (flag === 'theme') {
      if (!Object.hasOwn(themes, value)) throw new Error(`Choose a theme from ${Object.keys(themes).join(', ')}`);
      theme = themes[value];
    } else if (flag === 'product') {
      args.push('--media', 'product=' + value);
    } else {
      args.push('--ratios', value.split(',').map(r => r.trim() === '16:10' ? '1200x750' : r).join(','));
    }
  }

  const opts = parseVisualArgs(args, { theme: theme.preset, accent: theme.accent, ratios: sizes, autoFit: true });
  if (opts.ratioMode !== 'separate' || opts.ratios.some(r => !sizes.includes(r))) {
    throw new Error('Choose individual sizes from 1:1, 4:5, 9:16 and 16:10.');
  }
  if (Object.keys(opts.media).some(k => k !== 'product')) throw new Error('Use --product <photo.png>');
  return opts;
}

async function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) return console.log(usage);
  const opts = options(argv);
  const copy = await loadSlotData(opts.data, opts.set);
  for (const [key, value] of Object.entries(copy)) {
    if (!Object.hasOwn(defaults, key)) throw new Error(`Unknown text field: ${key}`);
    if (typeof value !== 'string' || !value.trim()) throw new Error(`Enter text for ${key}`);
  }

  const product = opts.media.product ?? fileURLToPath(new URL(
    '../../../packages/visual-skill-kit/demo-products/nord-collagen.png', import.meta.url,
  ));
  const template = await reference('template.html');
  const result = await buildVisualArtifacts({
    templateHtml: template.replace('<!-- days -->', '<i></i>'.repeat(30)),
    outDir: opts.out,
    theme: opts.theme,
    accent: opts.accent,
    ratios: opts.ratios,
    set: { ...defaults, ...copy, themePreset: opts.theme },
    media: { product },
    autoFit: opts.autoFit,
  });
  await renderAds(result.outDir, result.manifest);
}

main(process.argv.slice(2)).catch(error => {
  console.error('Could not create routine ads:', error.message);
  process.exitCode = 1;
});
