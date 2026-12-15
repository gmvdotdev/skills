import { readFile } from 'node:fs/promises';
import { compileDirectorStoryboard } from './lib/director-script.mjs';

const read = async name => JSON.parse(await readFile(new URL(`../references/${name}.json`, import.meta.url)));
export const defaults = await read('defaults');
const preset = await read('storyboard');

const generic = {
  brand: '', productName: 'the featured product',
  problem: 'Stuck on this part again?',
  agitate: 'Same workaround. Same problem.',
  solve: 'Here’s what I use instead.',
  proof: '', cta: 'Take a closer look.',
};
export const copyKeys = Object.keys(generic);

export function buildStoryboard({ overrides = {}, demo = true, durationSec = defaults.durationSec } = {}) {
  const useDemo = demo && Object.keys(overrides).length === 0;
  const copy = useDemo ? defaults : { ...generic, ...overrides };
  const { brand, productName, problem, agitate, solve, proof, cta } = copy;
  const subject = [brand, productName].filter(Boolean).join(' ');
  const lines = [problem, agitate, solve, cta];
  const shots = preset.shots.map(({ visual, demoVisual, startSec, endSec, ...shot }, i) => ({
    ...shot,
    startSec: startSec * durationSec / defaults.durationSec,
    endSec: endSec * durationSec / defaults.durationSec,
    visual: useDemo ? demoVisual : visual,
    voiceover: lines[i],
  }));
  const board = compileDirectorStoryboard({
    style: defaults.style, aspect: defaults.aspect, durationSec, brand, productName, shots,
    emotionArc: 'frustration → failed workaround → relief → quiet confidence',
  });

  // Replace the kit's bottle-specific prompt with the actual prop and withhold it until the reveal.
  const anchor = `Match the exact silhouette, proportions, materials, colors and lettering of ${subject} in the uploaded photo. No warped geometry or invented branding. ${copy.productVisualAnchor ?? ''}`.trim();
  board.shots.forEach((shot, i) => {
    shot.videoPrompt = `${shots[i].visual} ${i < 2 ? 'Keep the reference product off camera.' : anchor}`;
  });
  if (useDemo) {
    const cue = board.captionCues[1];
    cue.lines = ['Soda? Too sweet.', 'Weird aftertaste. Jitters.'];
    cue.text = cue.lines.join('\n');
  }
  board.shots[3].proof = proof;
  board.masterPrompt = [
    `Shoot a realistic ${durationSec}-second vertical 9:16 live-action commercial. Full bleed from frame zero through the end, one continuous environment to all four edges in every shot.`,
    'The uploaded photo is a prop reference ONLY for shots 3 and 4. Start directly on the person in action. Never show a cutout, white intro, fade, bars, blurred extensions, borders, split screen or seams.',
    anchor,
    'Center the action and label slightly above mid-frame, leaving lower quarter and right edge free for later captions. No graphics, subtitles, watermarks or on-screen text except the original product print.',
    'Native synchronized stereo sound. One friendly female English voiceover, conversational and close, speaking only the quoted lines in time with each cut. No on-camera speech.',
    useDemo ? 'Keyboard taps, glass sliding, crisp ice clink and gentle fizz underneath.' : 'Record natural room tone and the exact sounds of each action.',
    ...board.shots.map((shot, i) =>
      `[${shot.startSec}–${shot.endSec}s] ${shots[i].visual} ${shot.camera}. ${shot.lighting}. ${shot.emotion}. "${shot.voiceover}"`),
  ].join(' ');
  return board;
}
