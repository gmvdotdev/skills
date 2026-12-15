#!/usr/bin/env node
// Factory D Hybrid Cinema + Kinetic Typography Motion Video skill runner.
// Generates genuine 10-second 48 kHz stereo studio product cinema (via user-supplied provider:
// Google Gemini Veo / OpenAI Sora / FAL Kling / HeyGen / OpenAI-Compatible) OR ingests a merchant's
// own raw --clip (or bundled --offline-sample / --dry-run preview), renders 4 razor-sharp transparent
// 720x1280 RGBA Kinetic Typography overlays strictly inside the TikTok 9:16 safe zone, and composites
// master.mp4, hover.mp4 (<= 2.4 MB), poster.webp, 16:10 cover.webp, qa-strip.png, captions.srt,
// prompt.txt, prompt-pack.json, storyboard.json, manifest.json, and video-receipt.json.

import { lstat, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectVideoProvider, generateByokVideo } from './lib/byok-video.mjs';
import { buildSrtSubtitles, compileDirectorStoryboard } from './lib/director-script.mjs';
import { extractLandscapeCoverFromVideo, postProduceVideo } from './lib/post-produce.mjs';
import { renderStillBatch } from './lib/render-media.mjs';

const SKILL_ROOT = fileURLToPath(new URL('../', import.meta.url));
const DEFAULTS_PATH = join(SKILL_ROOT, 'references/defaults.json');
const STORYBOARD_PATH = join(SKILL_ROOT, 'references/storyboard.json');
const SAMPLE_CLIP_PATH = join(SKILL_ROOT, 'assets/sample-preview.mp4');

const OVERLAY_WIDTH = 720;
const OVERLAY_HEIGHT = 1280;

// Strict TikTok 9:16 safe zone on 720x1280 canvas:
// left >= 52px, right >= 124px (128px used -> right edge <= 592px < 612px),
// top >= 115px (116px used), bottom >= 270px (272px used -> bottom edge <= 1008px < 1049.6px).
const SAFE_ZONE_720 = Object.freeze({
  left: 52,
  right: 128,
  top: 116,
  bottom: 272,
  safeWidth: 720 - 52 - 128,
  safeHeight: 1280 - 116 - 272,
});

const DEFAULT_OVERLAY_WINDOWS = Object.freeze([
  Object.freeze({ id: 'beat-1', role: 'launch_headline', startSec: 0.35, endSec: 2.55, placement: 'top-safe' }),
  Object.freeze({ id: 'beat-2', role: 'stat_callout_1', startSec: 2.75, endSec: 5.15, placement: 'bottom-safe' }),
  Object.freeze({ id: 'beat-3', role: 'stat_callout_2', startSec: 5.35, endSec: 7.55, placement: 'top-safe' }),
  Object.freeze({ id: 'beat-4', role: 'price_offer_card', startSec: 7.75, endSec: 9.9, placement: 'bottom-safe' }),
]);

function parseArgs(argv) {
  const opts = {
    outDir: './out',
    reference: '',
    clip: '',
    provider: '',
    model: '',
    durationSec: null,
    aspect: '',
    resolution: '',
    coverTimeSec: null,
    noOverlays: false,
    forceOverlays: false,
    dryRun: false,
    offlineSample: false,
    noSample: false,
    overrides: {},
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') { opts.help = true; continue; }
    if (token === '--no-overlays') { opts.noOverlays = true; continue; }
    if (token === '--force-overlays') { opts.forceOverlays = true; continue; }
    if (token === '--dry-run') { opts.dryRun = true; continue; }
    if (token === '--offline-sample') { opts.offlineSample = true; continue; }
    if (token === '--no-sample') { opts.noSample = true; continue; }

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
      if (val === undefined) throw new Error(`Missing value for ${flag}`);
      return val;
    };

    switch (flag) {
      case '--out':
        opts.outDir = next();
        break;
      case '--reference':
      case '--product':
        opts.reference = next();
        break;
      case '--media': {
        const pair = next();
        const sep = pair.indexOf('=');
        const key = sep > 0 ? pair.slice(0, sep).trim() : 'product';
        const val = sep > 0 ? pair.slice(sep + 1).trim() : pair.trim();
        if (key === 'product' || !opts.reference) opts.reference = val;
        break;
      }
      case '--clip':
        opts.clip = next();
        break;
      case '--provider':
        opts.provider = next().trim().toLowerCase();
        break;
      case '--model':
        opts.model = next().trim();
        break;
      case '--duration':
        opts.durationSec = Number(next());
        break;
      case '--aspect':
        opts.aspect = next().trim();
        break;
      case '--resolution':
        opts.resolution = next().trim();
        break;
      case '--cover-time':
        opts.coverTimeSec = Number(next());
        break;
      case '--set': {
        const pair = next();
        const sep = pair.indexOf('=');
        if (sep <= 0) throw new Error(`Invalid --set value "${pair}". Expected key=value.`);
        const k = pair.slice(0, sep).trim();
        const v = pair.slice(sep + 1).trim();
        opts.overrides[k] = v;
        break;
      }
      default:
        throw new Error(`Unknown argument: ${token}`);
    }
  }

  return opts;
}

async function fileExists(path) {
  const st = await lstat(path).catch(() => null);
  return Boolean(st && st.isFile() && st.size > 0);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizeHexColor(raw, fallback = '#E6C27A') {
  const cleaned = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex) {
  const safe = normalizeHexColor(hex, '#E6C27A');
  return {
    r: parseInt(safe.slice(1, 3), 16),
    g: parseInt(safe.slice(3, 5), 16),
    b: parseInt(safe.slice(5, 7), 16),
  };
}

function contrastTextOnHex(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.36 ? '#0A0B0F' : '#FFFFFF';
}

function computeSavingsBadge(price, compareAtPrice) {
  const parseAmount = raw => {
    const str = String(raw || '').trim();
    const symMatch = str.match(/^([$£€¥])/);
    const numMatch = str.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
    if (!numMatch) return null;
    return {
      symbol: symMatch ? symMatch[1] : '$',
      amount: Number(numMatch[1]),
    };
  };
  const cur = parseAmount(price);
  const cmp = parseAmount(compareAtPrice);
  if (!cur || !cmp || !(cmp.amount > cur.amount)) return '';
  const diff = cmp.amount - cur.amount;
  const formatted = Number.isInteger(diff) ? String(diff) : diff.toFixed(2);
  return `SAVE ${cur.symbol}${formatted}`;
}

function splitHeadlineForEditorialRhythm(headline) {
  const clean = String(headline || '').trim();
  if (!clean) return { line1: 'SILENCE,', line2: 'REENGINEERED' };
  if (clean.includes('\n')) {
    const [first, ...rest] = clean.split('\n').map(s => s.trim()).filter(Boolean);
    return { line1: first || clean, line2: rest.join(' ') };
  }
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 0 && commaIdx < clean.length - 1) {
    return {
      line1: clean.slice(0, commaIdx + 1).trim(),
      line2: clean.slice(commaIdx + 1).trim(),
    };
  }
  const words = clean.split(/\s+/);
  if (words.length >= 3) {
    const splitAt = Math.ceil(words.length / 2);
    return {
      line1: words.slice(0, splitAt).join(' '),
      line2: words.slice(splitAt).join(' '),
    };
  }
  return { line1: clean, line2: '' };
}

function splitStatAccentUnit(statValue) {
  const clean = String(statValue || '').trim();
  const match = clean.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(.+)$/);
  if (!match) return { num: clean, unit: '' };
  return { num: match[1], unit: match[2] };
}

function wrapOverlayShell({ accent, secondaryInk, placement, bodyHtml }) {
  const { r, g, b } = hexToRgb(accent);
  const pillInk = contrastTextOnHex(accent);
  const justify = placement === 'top-safe' ? 'flex-start' : 'flex-end';

  return `<!doctype html>
<html lang="en" data-safe-zone="tiktok-9x16">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${OVERLAY_WIDTH}, initial-scale=1" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${OVERLAY_WIDTH}px;
      height: ${OVERLAY_HEIGHT}px;
      overflow: hidden;
      background: transparent !important;
      font-family: "SF Pro Display", -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", "Arial", sans-serif;
      -webkit-font-smoothing: antialiased;
      text-rendering: geometricPrecision;
    }
    .canvas {
      position: relative;
      width: ${OVERLAY_WIDTH}px;
      height: ${OVERLAY_HEIGHT}px;
      background: transparent !important;
    }
    .safe-frame {
      position: fixed;
      top: ${SAFE_ZONE_720.top}px;
      left: ${SAFE_ZONE_720.left}px;
      right: ${SAFE_ZONE_720.right}px;
      bottom: ${SAFE_ZONE_720.bottom}px;
      display: flex;
      flex-direction: column;
      justify-content: ${justify};
      align-items: flex-start;
      pointer-events: none;
    }
    .glass-pill {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      max-width: ${SAFE_ZONE_720.safeWidth}px;
      padding: 7px 15px;
      border-radius: 999px;
      background: rgba(10, 11, 16, 0.86);
      border: 1.5px solid rgba(${r}, ${g}, ${b}, 0.58);
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
    }
    .pill-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: ${accent};
      box-shadow: 0 0 10px rgba(${r}, ${g}, ${b}, 0.9);
      flex-shrink: 0;
    }
    .eyebrow-text {
      color: ${accent};
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      line-height: 1.2;
      white-space: nowrap;
      overflow: hidden;
    }
    .hero-card {
      margin-top: 10px;
      width: fit-content;
      min-width: 390px;
      max-width: ${SAFE_ZONE_720.safeWidth}px;
      padding: 14px 24px 14px 20px;
      border-radius: 18px;
      background: linear-gradient(135deg, rgba(10, 11, 16, 0.88) 0%, rgba(16, 18, 25, 0.78) 100%);
      border: 1.25px solid rgba(255, 255, 255, 0.16);
      border-left: 4px solid ${accent};
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.48);
    }
    .headline-display {
      color: ${secondaryInk};
      font-size: 38px;
      font-weight: 900;
      line-height: 1.1;
      letter-spacing: -0.02em;
      text-transform: uppercase;
      text-shadow: 0 2px 14px rgba(0, 0, 0, 0.48);
      overflow-wrap: break-word;
      padding: 2px 6px 3px 0;
    }
    .headline-accent {
      display: block;
      color: ${accent};
      margin-top: 2px;
    }
    .hero-subline {
      margin-top: 8px;
      display: flex;
      align-items: center;
      gap: 9px;
      color: rgba(255, 255, 255, 0.84);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      line-height: 1.25;
    }
    .hero-subline-rule {
      width: 20px;
      height: 2px;
      border-radius: 2px;
      background: ${accent};
      flex-shrink: 0;
    }
    .stat-card {
      width: 444px;
      max-width: ${SAFE_ZONE_720.safeWidth}px;
      padding: 14px 22px 16px 22px;
      border-radius: 20px;
      background: linear-gradient(145deg, rgba(10, 11, 16, 0.88) 0%, rgba(17, 19, 27, 0.80) 100%);
      border: 1.5px solid rgba(${r}, ${g}, ${b}, 0.50);
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.52);
    }
    .stat-card-top {
      border-color: rgba(255, 255, 255, 0.18);
      border-top: 3.5px solid ${accent};
    }
    .stat-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .stat-kicker {
      color: rgba(255, 255, 255, 0.72);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      line-height: 1.25;
    }
    .stat-kicker-accent {
      color: ${accent};
    }
    .stat-value {
      margin-top: 4px;
      color: ${accent};
      font-size: 62px;
      font-weight: 900;
      line-height: 1.16;
      letter-spacing: -0.025em;
      font-variant-numeric: tabular-nums;
      text-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
      padding: 2px 8px 3px 0;
    }
    .stat-value-white {
      color: ${secondaryInk};
    }
    .stat-unit-accent {
      color: ${accent};
      font-size: 48px;
      margin-left: 10px;
    }
    .stat-label-row {
      margin-top: 8px;
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .stat-tick {
      width: 4px;
      height: 18px;
      border-radius: 2px;
      background: ${accent};
      flex-shrink: 0;
    }
    .stat-label {
      color: ${secondaryInk};
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      line-height: 1.22;
      padding-right: 4px;
    }
    .power-bars {
      margin-top: 12px;
      display: flex;
      gap: 7px;
      width: 220px;
    }
    .power-seg {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: ${accent};
      box-shadow: 0 0 10px rgba(${r}, ${g}, ${b}, 0.55);
    }
    .power-seg-soft {
      background: rgba(${r}, ${g}, ${b}, 0.35);
      box-shadow: none;
    }
    .price-card {
      width: fit-content;
      min-width: 444px;
      max-width: ${SAFE_ZONE_720.safeWidth}px;
      padding: 16px 24px 18px 22px;
      border-radius: 22px;
      background: linear-gradient(155deg, rgba(10, 11, 16, 0.92) 0%, rgba(18, 20, 28, 0.86) 100%);
      border: 1.5px solid rgba(${r}, ${g}, ${b}, 0.65);
      box-shadow: 0 18px 44px rgba(0, 0, 0, 0.56);
    }
    .price-kicker {
      color: rgba(255, 255, 255, 0.76);
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      line-height: 1.25;
      padding-right: 4px;
    }
    .price-lockup {
      margin-top: 4px;
      display: flex;
      align-items: baseline;
      gap: 14px;
      flex-wrap: wrap;
    }
    .price-main {
      color: ${secondaryInk};
      font-size: 62px;
      font-weight: 900;
      line-height: 1.14;
      letter-spacing: -0.03em;
      font-variant-numeric: tabular-nums;
      padding: 2px 8px 3px 0;
    }
    .price-compare {
      color: rgba(255, 255, 255, 0.54);
      font-size: 28px;
      font-weight: 700;
      line-height: 1.18;
      font-variant-numeric: tabular-nums;
      text-decoration: line-through;
      text-decoration-thickness: 2.5px;
      text-decoration-color: rgba(${r}, ${g}, ${b}, 0.88);
      padding: 2px 6px 2px 0;
    }
    .savings-badge {
      align-self: center;
      padding: 5px 10px;
      border-radius: 8px;
      background: rgba(${r}, ${g}, ${b}, 0.18);
      border: 1px solid rgba(${r}, ${g}, ${b}, 0.55);
      color: ${accent};
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.10em;
      text-transform: uppercase;
      line-height: 1.2;
      white-space: nowrap;
    }
    .offer-pill {
      margin-top: 12px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      max-width: 100%;
      padding: 9px 18px;
      border-radius: 999px;
      background: ${accent};
      color: ${pillInk};
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      line-height: 1.2;
      box-shadow: 0 8px 22px rgba(${r}, ${g}, ${b}, 0.35);
    }
  </style>
</head>
<body>
  <main class="canvas" data-canvas="true" data-safe-zone="tiktok-9x16">
    <div class="safe-frame">
      ${bodyHtml}
    </div>
  </main>
</body>
</html>
`;
}

export function buildKineticOverlayHtmlList(copy) {
  const accent = normalizeHexColor(copy.accent, '#E6C27A');
  const secondaryInk = normalizeHexColor(copy.secondaryInk, '#FFFFFF');
  const { line1, line2 } = splitHeadlineForEditorialRhythm(copy.headline);
  const fullProductTag = [copy.brand, copy.productName].map(s => String(s || '').trim()).filter(Boolean).join(' · ');
  const stat2Parts = splitStatAccentUnit(copy.stat2Value);
  const savings = computeSavingsBadge(copy.price, copy.compareAtPrice);

  const beat1Body = `
      <div data-guard-box="beat-1-stack" style="width: 100%;">
        <div class="glass-pill">
          <span class="pill-dot"></span>
          <span class="eyebrow-text" data-guard-text="eyebrow" data-auto-fit-text="true">${escapeHtml(copy.eyebrow)}</span>
        </div>
        <div class="hero-card">
          <h1 class="headline-display" data-guard-text="headline" data-auto-fit-text="true">${escapeHtml(line1)}${line2 ? `<span class="headline-accent">${escapeHtml(line2)}</span>` : ''}</h1>
          <div class="hero-subline" data-guard-text="subline">
            <span class="hero-subline-rule"></span>
            <span>${escapeHtml(fullProductTag)}</span>
          </div>
        </div>
      </div>`;

  const eqSvg = `
    <svg width="62" height="18" viewBox="0 0 62 18" fill="none" aria-hidden="true">
      <rect x="0" y="9" width="4" height="9" rx="2" fill="${accent}" fill-opacity="0.45"/>
      <rect x="9" y="5" width="4" height="13" rx="2" fill="${accent}" fill-opacity="0.7"/>
      <rect x="18" y="1" width="4" height="17" rx="2" fill="${accent}"/>
      <rect x="27" y="4" width="4" height="14" rx="2" fill="${accent}" fill-opacity="0.85"/>
      <rect x="36" y="7" width="4" height="11" rx="2" fill="${accent}" fill-opacity="0.65"/>
      <rect x="45" y="11" width="4" height="7" rx="2" fill="${accent}" fill-opacity="0.45"/>
      <rect x="54" y="13" width="4" height="5" rx="2" fill="${accent}" fill-opacity="0.3"/>
    </svg>`;

  const beat2Body = `
      <div class="stat-card" data-guard-box="beat-2-card">
        <div class="stat-header">
          <div class="stat-kicker" data-guard-text="stat1-kicker">01 · ACOUSTIC SPEC</div>
          ${eqSvg}
        </div>
        <div class="stat-value" data-guard-text="stat1-value" data-auto-fit-text="true">${escapeHtml(copy.stat1Value)}</div>
        <div class="stat-label-row">
          <span class="stat-tick"></span>
          <div class="stat-label" data-guard-text="stat1-label" data-auto-fit-text="true">${escapeHtml(copy.stat1Label)}</div>
        </div>
      </div>`;

  const beat3ValueHtml = stat2Parts.unit
    ? `${escapeHtml(stat2Parts.num)}<span class="stat-unit-accent">${escapeHtml(stat2Parts.unit)}</span>`
    : escapeHtml(copy.stat2Value);

  const beat3Body = `
      <div class="stat-card stat-card-top" data-guard-box="beat-3-card">
        <div class="stat-header">
          <div class="stat-kicker stat-kicker-accent" data-guard-text="stat2-kicker">02 · ENDURANCE SPEC</div>
        </div>
        <div class="stat-value stat-value-white" data-guard-text="stat2-value" data-auto-fit-text="true">${beat3ValueHtml}</div>
        <div class="stat-label-row">
          <span class="stat-tick"></span>
          <div class="stat-label" data-guard-text="stat2-label" data-auto-fit-text="true">${escapeHtml(copy.stat2Label)}</div>
        </div>
        <div class="power-bars" aria-hidden="true">
          <span class="power-seg"></span>
          <span class="power-seg"></span>
          <span class="power-seg"></span>
          <span class="power-seg"></span>
          <span class="power-seg"></span>
        </div>
      </div>`;

  const beat4Body = `
      <div class="price-card" data-guard-box="beat-4-card">
        <div class="price-kicker" data-guard-text="price-kicker">${escapeHtml(fullProductTag)}</div>
        <div class="price-lockup">
          <span class="price-main" data-guard-text="price" data-auto-fit-text="true">${escapeHtml(copy.price)}</span>
          ${copy.compareAtPrice ? `<span class="price-compare" data-guard-text="compare-at">${escapeHtml(copy.compareAtPrice)}</span>` : ''}
          ${savings ? `<span class="savings-badge" data-guard-text="savings">${escapeHtml(savings)}</span>` : ''}
        </div>
        <div class="offer-pill" data-guard-text="offer-pill" data-auto-fit-text="true">${escapeHtml(copy.offerPill)}</div>
      </div>`;

  return [
    {
      ...DEFAULT_OVERLAY_WINDOWS[0],
      html: wrapOverlayShell({ accent, secondaryInk, placement: 'top-safe', bodyHtml: beat1Body }),
    },
    {
      ...DEFAULT_OVERLAY_WINDOWS[1],
      html: wrapOverlayShell({ accent, secondaryInk, placement: 'bottom-safe', bodyHtml: beat2Body }),
    },
    {
      ...DEFAULT_OVERLAY_WINDOWS[2],
      html: wrapOverlayShell({ accent, secondaryInk, placement: 'top-safe', bodyHtml: beat3Body }),
    },
    {
      ...DEFAULT_OVERLAY_WINDOWS[3],
      html: wrapOverlayShell({ accent, secondaryInk, placement: 'bottom-safe', bodyHtml: beat4Body }),
    },
  ];
}

function buildCinemaMasterPrompt(storyboard, { brand, productName, presetShots, hasCustomProductOverrides, defaults }) {
  const fullProduct = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ') || 'the featured product';
  const productAnchor =
    (!hasCustomProductOverrides && String(defaults.productVisualAnchor || '').trim()) ||
    `Keep the exact silhouette, proportions, materials, finish, color, and subtle original hardware branding of ${fullProduct} verbatim from the uploaded reference image; zero altered geometry, zero invented markings.`;

  const beatLines = storyboard.shots.map((shot, idx) => {
    const presetVisual = !hasCustomProductOverrides ? presetShots?.[idx]?.visual : '';
    const sceneAction = presetVisual || `Sleek slow orbital dark studio macro showcase of ${fullProduct} resting on a matte-black architectural stone pedestal.`;
    return `[${shot.startSec}s-${shot.endSec}s ${shot.role}] ${sceneAction} Camera: ${shot.camera}. Lighting: ${shot.lighting}. Mood: ${shot.emotion}.`;
  });

  return [
    `Sleek slow studio orbital showcase of ${fullProduct} resting centered on a dark matte-black obsidian architectural pedestal in a minimalist dark studio (${storyboard.durationSec}s vertical ${storyboard.aspect} cinema macro product commercial).`,
    'Use the uploaded reference image strictly as the exact physical product reference (NOT as a static white cutout or literal starting frame).',
    productAnchor,
    'Lighting & framing: dramatic architectural rim lighting with subtle warm champagne-gold highlights grazing the contoured edges and plush matte-black surfaces; frame the product squarely in the vertical middle stage with generous clean dark negative space in the upper 26% and lower 32% of the frame for post-production typography compositing.',
    'Audio (48 kHz stereo): subtle tactile acoustic studio sound design—refined atmospheric bass swell, delicate metallic micro-resonance, and hushed active-noise-cancellation acoustic stillness; zero spoken voiceover, zero narration.',
    'Visual cleanliness (HARD CONSTRAINT): STRICTLY NO burned-in text, NO captions, NO subtitles, NO prices, NO numbers, NO watermarks, NO UI graphics, NO logos invented beyond the exact reference product.',
    ...beatLines,
  ].join(' ');
}

function buildBeatSrtCues(copy, overlayWindows) {
  const priceLine = copy.compareAtPrice
    ? `${copy.price} (reg. ${copy.compareAtPrice}) · ${copy.offerPill}`
    : `${copy.price} · ${copy.offerPill}`;

  const texts = [
    `${copy.eyebrow} — ${copy.headline}`,
    `${copy.stat1Value} · ${copy.stat1Label}`,
    `${copy.stat2Value} · ${copy.stat2Label}`,
    priceLine,
  ];

  return overlayWindows.map((win, idx) => ({
    shotId: win.id,
    role: win.role,
    startSec: win.startSec,
    endSec: win.endSec,
    text: texts[idx],
  }));
}

async function renderKineticOverlayBatch(copy, outDir, overlayWindows) {
  const overlaysDir = join(outDir, 'overlays');
  await mkdir(overlaysDir, { recursive: true });
  const specs = buildKineticOverlayHtmlList(copy);
  const scratchHtmlDir = await mkdtemp(join(tmpdir(), 'kinetic-overlays-'));

  try {
    const jobs = [];
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const win = overlayWindows[i] || spec;
      const htmlPath = join(scratchHtmlDir, `${spec.id}.html`);
      const outPng = join(overlaysDir, `${spec.id}.png`);
      await writeFile(htmlPath, spec.html, 'utf8');
      jobs.push({
        id: spec.id,
        htmlPath,
        outPng,
        width: OVERLAY_WIDTH,
        height: OVERLAY_HEIGHT,
        dpr: 1,
        omitBackground: true,
        guard: true,
        autoFit: true,
        safeZone: 'tiktok-9x16',
        failOnGuard: true,
        _window: win,
      });
    }

    const rendered = await renderStillBatch(jobs);
    return rendered.map((res, idx) => {
      const win = jobs[idx]._window;
      return {
        id: res.id,
        role: win.role,
        placement: win.placement,
        startSec: win.startSec,
        endSec: win.endSec,
        file: `overlays/${res.id}.png`,
        pngPath: res.pngPath,
        width: res.width,
        height: res.height,
        bytes: res.pngBytes,
        guardOk: Boolean(res.guardReport?.ok),
        guardIssues: res.guardReport?.summary?.totalIssues ?? 0,
      };
    });
  } finally {
    await rm(scratchHtmlDir, { recursive: true, force: true });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const defaults = JSON.parse(await readFile(DEFAULTS_PATH, 'utf8'));
  const storyboardPreset = JSON.parse(await readFile(STORYBOARD_PATH, 'utf8'));

  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/create.mjs [options]',
        '  --reference / --product <product.png>   Product reference image for Mode A live studio cinema',
        '  --clip <raw.mp4>                        Mode B $0 offline compositing onto your own raw studio clip',
        '  --provider <gemini-veo|openai-sora|fal-kling|heygen|openai-compatible>',
        '  --model <model>                         Override video model (default: veo-2.0-generate-001)',
        '  --set key=value                         Customize brand, productName, eyebrow, headline, stat1Value,',
        '                                          stat1Label, stat2Value, stat2Label, price, compareAtPrice,',
        '                                          offerPill, accent, hook, benefit, cta',
        '  --no-overlays                           Export clean studio cinema without kinetic PNG overlays',
        '  --force-overlays                        Force compositing overlays even onto --offline-sample',
        '  --dry-run                               Inspect overlays, prompts, captions, and sample at $0 (mode="dry-run")',
        '  --offline-sample                        Package bundled sample preview + custom overlays at $0',
        '  --no-sample                             Skip bundled sample fallback when offline',
        '  --cover-time <sec>                      Timestamp (seconds) for 1200x750 16:10 cover.webp extraction',
        '  --out ./out                             Output directory',
      ].join('\n'),
    );
    return;
  }

  const outDir = resolve(process.cwd(), opts.outDir);
  await mkdir(outDir, { recursive: true });

  const brand = opts.overrides.brand ?? defaults.brand;
  const productName = opts.overrides.productName ?? defaults.productName;
  const eyebrow = opts.overrides.eyebrow ?? (opts.overrides.brand ? `NEW LAUNCH · ${brand}` : defaults.eyebrow);
  const headline = opts.overrides.headline ?? defaults.headline;
  const stat1Value = opts.overrides.stat1Value ?? defaults.stat1Value;
  const stat1Label = opts.overrides.stat1Label ?? defaults.stat1Label;
  const stat2Value = opts.overrides.stat2Value ?? defaults.stat2Value;
  const stat2Label = opts.overrides.stat2Label ?? defaults.stat2Label;
  const price = opts.overrides.price ?? defaults.price;
  const compareAtPrice = opts.overrides.compareAtPrice !== undefined
    ? opts.overrides.compareAtPrice
    : defaults.compareAtPrice;
  const offerPill = opts.overrides.offerPill ?? defaults.offerPill;
  const accent = normalizeHexColor(opts.overrides.accent ?? defaults.accent, '#E6C27A');
  const secondaryInk = normalizeHexColor(opts.overrides.secondaryInk ?? defaults.secondaryInk, '#FFFFFF');
  const hook = opts.overrides.hook ?? `${eyebrow} — ${headline}`;
  const benefit = opts.overrides.benefit ?? `${stat1Value} ${stat1Label} · ${stat2Value} ${stat2Label}`;
  const cta = opts.overrides.cta ?? `${price} · ${offerPill}`;
  const emotionArc = opts.overrides.emotionArc ?? defaults.emotionArc;

  const durationSec = Number.isFinite(opts.durationSec) && opts.durationSec > 0
    ? opts.durationSec
    : Number(defaults.durationSec) || 10;
  const aspect = opts.aspect || defaults.aspect || '9:16';
  const resolution = opts.resolution || defaults.resolution || '720p';
  const fps = Number(defaults.fps) || 24;
  const coverTimeSec = Number.isFinite(opts.coverTimeSec) && opts.coverTimeSec >= 0
    ? opts.coverTimeSec
    : Number(defaults.coverTimeSec) || 1.4;

  const copy = {
    brand,
    productName,
    eyebrow,
    headline,
    stat1Value,
    stat1Label,
    stat2Value,
    stat2Label,
    price,
    compareAtPrice,
    offerPill,
    accent,
    secondaryInk,
    hook,
    benefit,
    cta,
  };

  const overlayWindows = Array.isArray(storyboardPreset.overlayBeats) && storyboardPreset.overlayBeats.length === 4
    ? storyboardPreset.overlayBeats
    : DEFAULT_OVERLAY_WINDOWS;

  const hasCustomProductOverrides = Boolean(opts.overrides.brand || opts.overrides.productName);
  const storyboard = compileDirectorStoryboard({
    style: defaults.style,
    brand,
    productName,
    hook,
    benefit,
    cta,
    price,
    emotionArc,
    durationSec,
    aspect,
    shots: hasCustomProductOverrides ? null : storyboardPreset.shots,
  });

  const cinemaMasterPrompt = buildCinemaMasterPrompt(storyboard, {
    brand,
    productName,
    presetShots: storyboardPreset.shots,
    hasCustomProductOverrides,
    defaults,
  });
  storyboard.masterPrompt = cinemaMasterPrompt;
  storyboard.overlayBeats = overlayWindows;

  const beatCues = buildBeatSrtCues(copy, overlayWindows);
  storyboard.captionCues = beatCues;
  const srtContent = buildSrtSubtitles(beatCues);

  const detected = detectVideoProvider();
  const resolvedProvider = opts.provider || detected.provider || defaults.defaultProvider || 'gemini-veo';
  const resolvedModel = opts.model || detected.model || defaults.defaultModel || 'veo-2.0-generate-001';

  const promptPack = {
    slug: defaults.slug,
    style: storyboard.style,
    brand,
    productName,
    aspect,
    resolution,
    durationSec,
    fps,
    coverTimeSec,
    accent,
    provider: resolvedProvider,
    model: resolvedModel,
    masterPrompt: storyboard.masterPrompt,
    shots: storyboard.shots,
    overlayBeats: overlayWindows,
    kineticCopy: {
      eyebrow,
      headline,
      stat1Value,
      stat1Label,
      stat2Value,
      stat2Label,
      price,
      compareAtPrice,
      offerPill,
    },
    safeZone: SAFE_ZONE_720,
  };

  await Promise.all([
    writeFile(join(outDir, 'storyboard.json'), JSON.stringify(storyboard, null, 2) + '\n', 'utf8'),
    writeFile(join(outDir, 'captions.srt'), srtContent, 'utf8'),
    writeFile(join(outDir, 'prompt.txt'), cinemaMasterPrompt + '\n', 'utf8'),
    writeFile(join(outDir, 'prompt-pack.json'), JSON.stringify(promptPack, null, 2) + '\n', 'utf8'),
  ]);

  // Render the 4 customizable transparent 720x1280 Kinetic Typography RGBA PNGs
  // (unless --no-overlays is explicitly set). Runs even in --dry-run / --offline-sample so
  // merchants and evals always verify custom overlay typography & safe-zone layout at $0.
  let renderedOverlays = [];
  if (!opts.noOverlays) {
    renderedOverlays = await renderKineticOverlayBatch(copy, outDir, overlayWindows);
  }

  let generationResult;
  let sourceClipForPost = '';
  let executionMode = 'dry-run';
  let sourceAlreadyHasOverlays = false;
  let bundledSampleUsed = false;

  if (opts.clip) {
    executionMode = 'local-clip';
    generationResult = await generateByokVideo({
      clipPath: opts.clip,
      outPath: join(outDir, 'raw-clip.mp4'),
      cwd: process.cwd(),
    });
    sourceClipForPost = generationResult.outPath;
    sourceAlreadyHasOverlays = false;
  } else if (!opts.dryRun && !opts.offlineSample && detected.hasKey) {
    executionMode = 'live';
    generationResult = await generateByokVideo({
      prompt: storyboard.masterPrompt,
      referenceImagePath: opts.reference,
      provider: resolvedProvider,
      model: resolvedModel,
      durationSec,
      aspectRatio: aspect,
      resolution,
      outPath: join(outDir, 'raw-clip.mp4'),
      dryRun: false,
      cwd: process.cwd(),
    });
    sourceClipForPost = generationResult.outPath;
    sourceAlreadyHasOverlays = false;
  } else {
    generationResult = await generateByokVideo({
      prompt: storyboard.masterPrompt,
      referenceImagePath: opts.reference,
      provider: resolvedProvider,
      model: resolvedModel,
      durationSec,
      aspectRatio: aspect,
      resolution,
      outPath: join(outDir, 'raw-clip.mp4'),
      dryRun: true,
      cwd: process.cwd(),
    });
    const hasSample = !opts.noSample && (await fileExists(SAMPLE_CLIP_PATH));
    if (hasSample) {
      sourceClipForPost = SAMPLE_CLIP_PATH;
      sourceAlreadyHasOverlays = true;
      bundledSampleUsed = true;
    }
    // Honest mode reporting: --dry-run ALWAYS records mode "dry-run" even when packaging the bundled sample.
    executionMode = opts.dryRun ? 'dry-run' : (hasSample ? 'offline-sample' : 'dry-run');
  }

  // Smart Anti-Double-Overlay Logic:
  // Composite the 4 transparent kinetic overlays onto live BYOK footage or user --clip footage
  // (or when --force-overlays is set), while avoiding duplicate overlay stacking on the bundled sample.
  const shouldCompositeOverlays = Boolean(
    sourceClipForPost &&
    !opts.noOverlays &&
    renderedOverlays.length > 0 &&
    (opts.forceOverlays || !sourceAlreadyHasOverlays),
  );

  const captionOverlayPngs = shouldCompositeOverlays
    ? renderedOverlays.map(item => ({
        pngPath: item.pngPath,
        startSec: item.startSec,
        endSec: item.endSec,
      }))
    : [];

  let postResult = null;
  let coverResult = null;
  if (sourceClipForPost) {
    postResult = await postProduceVideo({
      rawClipPath: sourceClipForPost,
      outDir,
      captionOverlayPngs,
      masterWidth: 720,
      masterHeight: 1280,
      previewWidth: 720,
      previewHeight: 1280,
      fps,
      masterCrf: 20,
      previewCrf: 23,
      maxPreviewBytes: 2400 * 1024,
      maxPosterBytes: 120 * 1024,
    });
    coverResult = await extractLandscapeCoverFromVideo(
      postResult.hoverPath,
      join(outDir, 'cover.webp'),
      {
        timeSec: coverTimeSec,
        width: 1200,
        height: 750,
        quality: 86,
        maxBytes: 120 * 1024,
      },
    );
  }

  const overlaySummary = renderedOverlays.map(({ pngPath: _unused, ...rest }) => rest);

  const manifest = {
    schemaVersion: 1,
    slug: defaults.slug,
    mode: executionMode,
    bundledSampleUsed,
    provider: generationResult.provider,
    model: generationResult.model || resolvedModel,
    referenceImage: opts.reference || null,
    localClip: opts.clip || null,
    durationSec,
    aspect,
    fps,
    coverTimeSec,
    accent,
    overlaysRendered: renderedOverlays.length,
    overlaysComposited: shouldCompositeOverlays,
    antiDoubleOverlayApplied: Boolean(sourceAlreadyHasOverlays && !opts.forceOverlays && !opts.noOverlays),
    safeZone: SAFE_ZONE_720,
    overlays: overlaySummary,
    copy: {
      brand,
      productName,
      eyebrow,
      headline,
      stat1Value,
      stat1Label,
      stat2Value,
      stat2Label,
      price,
      compareAtPrice,
      offerPill,
    },
    ...(postResult
      ? {
          master: postResult.master,
          hover: postResult.hover,
          poster: {
            file: 'poster.webp',
            bytes: postResult.poster.bytes,
            quality: postResult.poster.quality,
            encoder: postResult.poster.encoder,
          },
          qaStrip: {
            file: 'qa-strip.png',
            bytes: postResult.qaStrip.bytes,
            timestamps: postResult.qaStrip.timestamps,
          },
        }
      : {}),
    ...(coverResult
      ? {
          cover: {
            file: 'cover.webp',
            width: coverResult.width,
            height: coverResult.height,
            bytes: coverResult.bytes,
            timeSec: coverResult.timeSec,
            mode: coverResult.mode,
          },
        }
      : {}),
  };

  const receipt = {
    slug: defaults.slug,
    mode: executionMode,
    bundledSampleUsed,
    provider: generationResult.provider,
    model: generationResult.model || resolvedModel,
    referenceImage: opts.reference || null,
    requestPreview: generationResult.requestPreview || null,
    durationSec,
    aspect,
    fps,
    coverTimeSec,
    overlaysRendered: renderedOverlays.length,
    overlaysComposited: shouldCompositeOverlays,
    ...(postResult
      ? {
          hover: postResult.hover,
          poster: {
            bytes: postResult.poster.bytes,
            quality: postResult.poster.quality,
            encoder: postResult.poster.encoder,
          },
        }
      : {}),
    ...(coverResult
      ? {
          cover: {
            width: coverResult.width,
            height: coverResult.height,
            bytes: coverResult.bytes,
            timeSec: coverResult.timeSec,
            mode: coverResult.mode,
          },
        }
      : {}),
  };

  await Promise.all([
    writeFile(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8'),
    writeFile(join(outDir, 'video-receipt.json'), JSON.stringify(receipt, null, 2) + '\n', 'utf8'),
  ]);

  console.log(
    `OK ${defaults.slug} [${executionMode}] · overlays=${renderedOverlays.length} (composited=${shouldCompositeOverlays})` +
      (postResult
        ? ` · hover=${(postResult.hover.bytes / 1024).toFixed(1)}KB (${postResult.hover.hasAudio ? postResult.hover.audioCodec : 'no-audio'}) · cover=${(coverResult.bytes / 1024).toFixed(1)}KB`
        : ''),
  );
}

main().catch((err) => {
  console.error('FAIL create:', err.message);
  process.exitCode = 1;
});
