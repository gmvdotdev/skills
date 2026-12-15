import { join } from 'node:path';
import { computeSafeZoneBox, wrapCaptionLines } from './lib/director-script.mjs';
import { defaults } from './storyboard.mjs';

const frame = { width: 720, height: 1280 };
const box = computeSafeZoneBox(frame);

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export async function captionOverlays(board, dir) {
  const { default: sharp } = await import('sharp').catch(() => {
    throw new Error('Install sharp locally to use --burn-captions, or use the separate SRT file.');
  });

  // Render only transparent type layers. All moving imagery and sound come from the source MP4.
  async function label(text, size, color) {
    const rendered = sharp({ text: {
      text: `<span foreground="${color}">${escape(text)}</span>`,
      font: `Arial Bold ${size}`, rgba: true, align: 'center',
    } });
    return rendered.resize({ width: box.safeWidth - 68, withoutEnlargement: true })
      .png().toBuffer({ resolveWithObject: true });
  }

  return Promise.all(board.captionCues.map(async (cue, i) => {
    const shot = board.shots[i];
    const cta = shot.role === 'cta';
    const title = await label(cue.text, cta ? 34 : 44, cta ? '#102c23' : '#ffffff');
    const proofLines = shot.proof?.split(' · ') ?? [];
    const detail = proofLines.length === 3
      ? proofLines.join('\n')
      : wrapCaptionLines(shot.proof).join('\n');
    const proof = detail ? await label(detail, 30, '#ffffff') : null;
    const width = Math.max(title.info.width, proof?.info.width ?? 0) + 52;
    const height = title.info.height + 36;
    const center = box.left + Math.floor(cta ? width / 2 + 8 : box.safeWidth / 2);
    const top = cta ? box.top + 20 + (proof ? proof.info.height + 40 : 0)
      : frame.height - box.bottom - 12 - height;
    const left = center - Math.floor(width / 2);
    const layers = [];
    function panel(y, h, fill, type) {
      const rect = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}"><rect width="100%" height="100%" rx="18" fill="${fill}" fill-opacity="1"/></svg>`;
      layers.push({ input: Buffer.from(rect), left, top: y });
      layers.push({ input: type.data, left: center - Math.floor(type.info.width / 2), top: y + Math.floor((h - type.info.height) / 2) });
    }
    if (proof) panel(top - proof.info.height - 40, proof.info.height + 30, '#0b2d25', proof);
    panel(top, height, cta ? '#ffda70' : shot.role === 'product_hero' ? defaults.accent : '#102822', title);
    const pngPath = join(dir, `caption-${i}.png`);
    await sharp({ create: { ...frame, channels: 4, background: '#00000000' } }).composite(layers).png().toFile(pngPath);
    // The kit includes both endpoints. Stop before the next cue's first frame.
    return { pngPath, startSec: cue.startSec, endSec: cue.endSec - 0.001 };
  }));
}
