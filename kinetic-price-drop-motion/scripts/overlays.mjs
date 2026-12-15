import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderStillBatch } from './lib/render-media.mjs';

export const FRAME = Object.freeze({ width: 720, height: 1280 });

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = text => text.replace(/[&<>"']/g, char => HTML_ENTITIES[char]);
const guarded = (tag, name, text, className = '') =>
  `<${tag} class="${className}" data-guard-text="${name}" data-auto-fit-text>${escapeHtml(text)}</${tag}>`;

function luminance(hex) {
  const channels = hex.match(/[0-9a-f]{2}/gi).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function overlayHtml(body, placement, accent, safeZone) {
  const colorLuminance = luminance(accent);
  const pillInk = (colorLuminance + 0.05) / 0.05 >= 4.5 ? '#000000' : '#FFFFFF';
  // Compare against the lightest glass color after compositing onto white.
  const accentInk = (colorLuminance + 0.05) / (luminance('#302923') + 0.05) >= 4.5
    ? accent
    : '#FFFFFF';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  html, body { width: ${FRAME.width}px; height: ${FRAME.height}px; margin: 0; background: transparent; }
  body {
    color: #FFFFFF;
    font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
    font-weight: 800;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }
  .safe {
    position: absolute;
    inset: ${safeZone.top + 6}px ${safeZone.right + 6}px ${safeZone.bottom + 6}px ${safeZone.left + 6}px;
    display: flex;
    align-items: ${placement === 'top' ? 'flex-start' : 'flex-end'};
  }
  .stack { max-width: 100%; }
  .glass {
    padding: 12px 19px 14px;
    border: 1px solid rgba(255, 255, 255, .2);
    border-radius: 17px;
    background: linear-gradient(135deg, rgba(13, 11, 11, .96), rgba(33, 25, 20, .95));
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, .09);
  }
  .lead { border-left: 4px solid ${accent}; padding-block: 8px 10px; }
  .offer { border-top: 3px solid ${accent}; }
  .eyebrow {
    display: inline-block;
    margin-bottom: 7px;
    padding: 6px 13px;
    border-radius: 100px;
    color: ${accentInk};
  }
  .headline, .proof {
    font-size: 39px;
    font-weight: 900;
    line-height: 1.04;
    letter-spacing: -.025em;
  }
  .headline { font-size: 36px; }
  .accent { color: ${accentInk}; }
  .prices {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 14px;
    font-variant-numeric: tabular-nums;
  }
  .sale {
    font-size: 66px;
    font-weight: 900;
    line-height: 1.15;
    letter-spacing: -.04em;
  }
  .offer .sale { font-size: 46px; }
  .old {
    color: #E6DDD4;
    font-size: 26px;
    text-decoration: line-through;
    text-decoration-thickness: 2px;
  }
  .label, .pill {
    font-size: 16px;
    line-height: 1.18;
    letter-spacing: .045em;
  }
  .perks {
    margin-top: 7px;
    font-size: 18px;
    line-height: 1.18;
  }
  .pill {
    display: inline-block;
    max-width: 100%;
    margin-top: 7px;
    padding: 6px 12px;
    border-radius: 100px;
    background: ${accent};
    color: ${pillInk};
  }
  [data-guard-text] { max-width: 100%; overflow-wrap: anywhere; }
</style>
</head>
<body>
<main class="safe">
  <section class="stack" data-guard-box="card-stack">${body}</section>
</main>
</body>
</html>`;
}

export function buildOverlayCards(copy) {
  const sentences = copy.headline.match(/^(.+?[.!?])\s+(.+)$/);
  const opening = `
    ${guarded('div', 'eyebrow', copy.eyebrow, 'glass eyebrow label')}
    <div class="glass lead">
      ${guarded('div', 'headline', sentences?.[1] ?? copy.headline, 'headline')}
      ${sentences ? guarded('div', 'headline-close', sentences[2], 'headline accent') : ''}
    </div>`;
  const sale = guarded('span', 'sale-price', copy.salePrice, 'sale');
  const original = copy.originalPrice ? guarded('s', 'original-price', copy.originalPrice, 'old') : '';
  const priceReveal = `
    <div class="glass lead">
      <div class="prices">${original}${sale}</div>
      ${copy.savingsBadge ? guarded('div', 'savings', copy.savingsBadge, 'pill') : ''}
    </div>`;
  const proof = `
    <div class="glass lead">
      ${guarded('div', 'product-spec', copy.specHighlight, 'proof accent')}
      ${guarded('div', 'shipping-and-warranty', copy.shippingPerks, 'perks')}
    </div>`;
  const urgency = `
    <div class="glass offer">
      ${guarded('div', 'countdown', copy.countdownText, 'label accent')}
      <div class="prices">${sale}${original}</div>
      ${guarded('div', 'promo', copy.offer, 'pill')}
    </div>`;

  return [
    { body: opening, caption: [copy.eyebrow, copy.headline].join('\n') },
    { body: priceReveal, caption: [copy.originalPrice && `Was ${copy.originalPrice}`, `Now ${copy.salePrice}`, copy.savingsBadge].filter(Boolean).join(' · ') },
    { body: proof, caption: [copy.specHighlight, copy.shippingPerks].join('\n') },
    { body: urgency, caption: [copy.countdownText, [copy.salePrice, copy.originalPrice && `was ${copy.originalPrice}`].filter(Boolean).join(' · '), copy.offer].join('\n') },
  ];
}

export async function renderOverlayCards({ cards, beats, outDir, accent, safeZone }) {
  const overlaysDir = join(outDir, 'overlays');
  await mkdir(overlaysDir, { recursive: true });
  const scratch = await mkdtemp(join(tmpdir(), 'gmv-price-drop-overlays-'));
  try {
    const jobs = await Promise.all(beats.map(async (beat, index) => {
      const htmlPath = join(scratch, `${beat.id}.html`);
      await writeFile(htmlPath, overlayHtml(cards[index].body, beat.placement, accent, safeZone));
      return {
        ...FRAME,
        id: beat.id,
        htmlPath,
        outPng: join(overlaysDir, `${beat.id}.png`),
        dpr: 1,
        omitBackground: true,
        safeZone: 'tiktok-9x16',
        autoFit: true,
        failOnGuard: true,
      };
    }));
    const renders = await renderStillBatch(jobs);
    return renders.map((render, index) => ({
      ...beats[index],
      pngPath: render.pngPath,
      file: `overlays/${render.id}.png`,
      width: render.width,
      height: render.height,
      bytes: render.pngBytes,
      guardOk: render.guardReport?.ok === true,
      guardIssues: render.guardReport?.summary.totalIssues ?? null,
    }));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
