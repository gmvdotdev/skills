import { readFile } from 'node:fs/promises';
import { compileDirectorStoryboard } from './lib/director-script.mjs';

const readPreset = async name =>
  JSON.parse(await readFile(new URL(`../references/${name}.json`, import.meta.url), 'utf8'));
export const defaults = await readPreset('defaults');
const preset = await readPreset('storyboard');

const generic = {
  brand: '',
  productName: 'the featured product',
  packagingNote: 'Match the packaging in the reference.',
  hook: "Let's open this together.",
  benefit: 'Oh, I like how this feels.',
  detail: 'Look at that detail.',
  cta: 'Take a closer look.',
};

export function buildStoryboard({ overrides, demo, durationSec, aspect, useSample }) {
  const copy = { ...defaults, ...(!demo && generic), ...overrides };
  const { brand, productName, price, emotionArc, packagingNote } = copy;
  const subject = [brand, productName].filter(Boolean).join(' ');
  const lines = [copy.hook, copy.benefit, price ? `${subject} is ${price}.` : copy.detail, copy.cta];
  const shots = preset.shots.map(({ visual, demoVisual, startSec, endSec, ...directions }, i) => ({
    ...directions,
    startSec: startSec * durationSec / defaults.durationSec,
    endSec: endSec * durationSec / defaults.durationSec,
    visual: demo ? `${visual} ${demoVisual}` : visual,
    voiceover: lines[i],
  }));
  const board = compileDirectorStoryboard({
    style: defaults.style, brand, productName, price, emotionArc, durationSec, aspect, shots,
  });
  if (useSample && demo && durationSec === defaults.durationSec) {
    board.captionCues.forEach((cue, i) => {
      [cue.startSec, cue.endSec] = preset.sampleCueTimes[i];
    });
  }

  // The shared compiler adds a bottle-specific anchor. Use the actual prop in every shot.
  const anchor = `Keep the exact shape, proportions, colors, finish and printed label of ${subject} from the reference. ${packagingNote}`;
  board.shots.forEach((shot, i) => {
    shot.videoPrompt = `${shots[i].visual} ${anchor}`;
  });
  board.masterPrompt = [
    `Authentic ${durationSec}-second ${aspect === '9:16' ? 'vertical ' : ''}${aspect} handheld smartphone morning unboxing on a bright minimalist Scandinavian oak kitchen counter.`,
    'Full-bleed, edge-to-edge natural footage from the very first frame. The uploaded photo is a prop reference only. No opening cutout or fade.',
    anchor,
    'Keep both hands and product inside the upper-middle TikTok safe zone, away from the bottom and right controls. Continuous room and counter to all edges.',
    'STRICTLY NO burned-in text, NO captions, NO watermarks, NO letterbox bars, NO blurred filler bands or seams. Only the physical product print is visible.',
    `Warm enthusiastic English creator first-impression voiceover. Speak only the quoted words. ${emotionArc}.`,
    `Synchronized stereo tactile ${demo ? 'cardboard and metal' : 'packaging'} sound design, quiet kitchen ambience, no music.`,
    ...board.shots.map((shot, i) =>
      `[${shot.startSec}-${shot.endSec}s] ${shots[i].visual} ${shot.camera}. ${shot.lighting}. ${shot.emotion}. "${shot.voiceover}"`),
  ].join(' ');
  return board;
}
