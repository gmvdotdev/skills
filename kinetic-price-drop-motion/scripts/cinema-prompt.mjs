export function buildCinemaPrompt({ copy, shots, durationSec, aspect, isDemo }) {
  const product = [copy.brand, copy.productName].filter(Boolean).join(' ') || 'the featured product';
  const scene = isDemo
    ? 'A moody warm-lit countertop studio commercial with a slow orbital camera move around the matte-black and brushed-steel KOVA Precision Espresso Machine pouring rich espresso with golden crema into a small ceramic demitasse. Gentle steam rises above the cup.'
    : `A warm, dark studio commercial with a slow orbital camera move around ${product}. Show the product in a way that makes its physical form and use immediately clear.`;
  const sound = isDemo
    ? 'Authentic tactile espresso-extraction stereo sound design at 48 kHz: a low mechanical pump hum, soft liquid patter, a gentle steam hiss and quiet natural room tone. Match those sounds to the on-screen action.'
    : 'Authentic tactile stereo sound at 48 kHz that follows the visible product action, with quiet natural room tone.';
  const beatNotes = isDemo
    ? shots.map(shot => `${shot.startSec}s to ${shot.endSec}s: ${shot.visual} ${shot.camera} ${shot.lighting}`)
    : ['Start with the full product in view, show the product in use, then settle on a clear hero angle.'];

  return [
    `Create one continuous ${durationSec}-second ${aspect} vertical studio cinema take. ${scene}`,
    'Use the image only as a physical product reference. Preserve the silhouette, finishes, controls and existing hardware markings. Frame 1 already shows the lit studio, with no white cutout, white background, introductory still, fade-in or jump cut.',
    'Keep the entire product and its action centered between 26% and 66% of frame height throughout the take. Leave clean, dark negative space in the upper and lower parts of the frame for graphics added later.',
    `${sound} No voiceover, dialogue or music.`,
    'STRICTLY NO burned-in text, NO captions, NO subtitles, NO prices, NO watermarks, no graphics and no invented marks.',
    ...beatNotes,
  ].join(' ');
}
