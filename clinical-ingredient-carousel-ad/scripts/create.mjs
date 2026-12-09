#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVisualArtifacts, parseVisualArgs } from './lib/slot-builder.mjs';

const SKILL_DIR = dirname(dirname(fileURLToPath(import.meta.url)));

const USAGE = `Usage: node scripts/create.mjs --out <dir> [options]

Options:
  --out <dir>              Output directory (default: ./out)
  --theme <preset>         Theme preset: clinical-white, warm-editorial, bold-dtc, obsidian-luxury, amazon-clean
  --accent <hex>           Brand accent hex color (default: #0F766E)
  --ratios <list>          Comma-separated ratios (default: 1:1,4:5,9:16)
  --media product=<path>   Product cutout image (PNG/WebP/SVG)
  --data <json>            Optional JSON file overriding text slots
  --set key=value          Override individual slot values (repeatable)
  --auto-fit               Enable bounded headline auto-fit scaling
  --help                   Show this message
`;

async function main() {
  const defaults = JSON.parse(await readFile(join(SKILL_DIR, 'references/defaults.json'), 'utf8'));
  const opts = parseVisualArgs(process.argv.slice(2), {
    out: './out',
    theme: 'clinical-white',
    accent: '#0F766E',
    ratios: ['1:1', '4:5', '9:16'],
    set: defaults,
    autoFit: true,
  });

  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const templateHtml = await readFile(join(SKILL_DIR, 'references/template.html'), 'utf8');
  const result = await buildVisualArtifacts({
    templateHtml,
    outDir: opts.out,
    theme: opts.theme,
    accent: opts.accent,
    ratios: opts.ratios,
    dataPath: opts.data,
    set: opts.set,
    media: opts.media,
    autoFit: opts.autoFit,
    ratioMode: opts.ratioMode,
  });

  console.log(`Built clinical-ingredient-carousel-ad (${result.outputs.length} ratio artifact(s)) in ${result.outDir}`);
  for (const out of result.outputs) {
    console.log(`  - ${out.file} (${out.width}x${out.height}${out.safeZone ? ' · ' + out.safeZone : ''})`);
  }
}

main().catch((error) => {
  console.error('FAIL clinical-ingredient-carousel-ad create:', error.message);
  process.exitCode = 1;
});
