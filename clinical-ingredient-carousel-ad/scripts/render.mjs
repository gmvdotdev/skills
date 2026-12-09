#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { formatGuardReport } from './lib/layout-guard.mjs';
import { renderStillBatch } from './lib/render-media.mjs';

function parseArgs(argv) {
  const opts = { dir: './out', dpr: 2, quality: 86, autoFit: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') opts.help = true;
    else if (token === '--dir' || token === '--in') opts.dir = argv[++i];
    else if (token === '--dpr') opts.dpr = Number(argv[++i]);
    else if (token === '--quality') opts.quality = Number(argv[++i]);
    else if (token === '--auto-fit') opts.autoFit = true;
    else throw new Error(`Unknown argument: ${token}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node scripts/render.mjs --dir <build-dir> [--dpr 2] [--quality 86] [--auto-fit]');
    return;
  }

  const buildDir = resolve(process.cwd(), opts.dir);
  const manifest = JSON.parse(await readFile(join(buildDir, 'build-manifest.json'), 'utf8'));
  const rendersDir = join(buildDir, 'renders');

  const jobs = manifest.outputs.map((item) => {
    const slug = item.ratio.replace(/[^a-z0-9]+/gi, 'x');
    return {
      id: item.ratio,
      htmlPath: join(buildDir, item.file),
      outPng: join(rendersDir, `ad-${slug}.png`),
      outWebp: join(rendersDir, `ad-${slug}.webp`),
      width: item.width,
      height: item.height,
      dpr: opts.dpr,
      guard: true,
      autoFit: opts.autoFit || Boolean(manifest.autoFit),
      safeZone: item.safeZone || undefined,
      failOnGuard: true,
      webpQuality: opts.quality,
    };
  });

  const results = await renderStillBatch(jobs);
  for (const res of results) {
    console.log(`${res.id}: ${formatGuardReport(res.guardReport)} -> ${res.webpPath || res.pngPath}`);
  }
}

main().catch((error) => {
  console.error('FAIL clinical-ingredient-carousel-ad render:', error.message);
  process.exitCode = 1;
});
