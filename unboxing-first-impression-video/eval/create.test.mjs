import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { create } from '../scripts/create.mjs';

const spec = JSON.parse(await readFile(new URL('./eval.json', import.meta.url)));
const sample = fileURLToPath(new URL('../assets/sample-preview.mp4', import.meta.url));
const custom = ['--set', 'brand=SOLA', '--set', 'productName=Glow Serum'];

async function localRun(t, args) {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  const dir = await mkdtemp(join(tmpdir(), 'unboxing-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await create([...args, '--out', dir]);
  assert.equal(network.mock.callCount(), 0);
  const load = file => readFile(join(dir, file), 'utf8');
  const manifest = JSON.parse(await load('manifest.json'));
  return { dir, load, manifest };
}

test('demo dry run checks every declared file and the encoded video', async t => {
  const { dir, load, manifest } = await localRun(t, spec.createArgs);
  for (const { kind, file } of spec.assertions) {
    assert.equal(kind, 'exists');
    const info = await stat(join(dir, file));
    assert.ok(info.isFile() && info.size > 0, file);
  }
  assert.equal(manifest.mode, 'dry-run');
  assert.equal(manifest.source, 'sample');
  const v = manifest.hover;
  assert.deepEqual([v.codec, v.pixFmt, v.width, v.height, v.rFps, v.avgFps, v.nbFrames, v.durationSec],
    ['h264', 'yuv420p', 720, 1280, 24, 24, 240, 10]);
  assert.deepEqual([v.audioCodec, v.audioChannels, v.audioSampleRate], ['aac', 2, 48000]);
  assert.ok(v.bytes <= 2500000 && manifest.cover.bytes <= 120000 && manifest.poster.bytes <= 120000);
  assert.match(await load('captions.srt'), /00:00:06,800 --> 00:00:09,400/);
  assert.match(await load('prompt-pack.json'), /NORD MARINE COLLAGEN PEPTIDES/);
});

test('custom clip uses four neutral shots and bypasses live generation', async t => {
  const { manifest, load } = await localRun(t, ['--provider', 'openai-compatible', '--clip', sample, ...custom]);
  assert.equal(manifest.mode, 'local-clip');
  for (const file of ['storyboard.json', 'prompt-pack.json', 'captions.srt']) {
    assert.doesNotMatch(await load(file), /NORD|collagen|peptides|steel lid|bottle|jar\b/i);
  }
  const board = JSON.parse(await load('storyboard.json'));
  assert.match(board.masterPrompt, /SOLA Glow Serum/);
  assert.deepEqual(board.shots.map(s => [s.startSec, s.endSec]), [[0, 2.5], [2.5, 5], [5, 7.5], [7.5, 10]]);
});

test('plan only scales the beats and preserves every merchant setting', async t => {
  const fields = ['hook=Open it!', 'benefit=Soft to touch.', 'cta=Shop here.', 'price=$42', 'packagingNote=Amber glass', 'emotionArc=Calm to curious'];
  const { dir, manifest, load } = await localRun(t, [
    '--dry-run', '--no-sample', '--duration=8', '--aspect=1:1', '--resolution=1080p', '--cover-time=3',
    '--provider=openai-compatible', ...custom, ...fields.flatMap(pair => ['--set', pair]),
  ]);
  assert.equal(manifest.mode, 'dry-run');
  assert.equal(manifest.source, null);
  assert.ok(!(await readdir(dir)).some(name => name.endsWith('.mp4')));
  const board = JSON.parse(await load('storyboard.json'));
  assert.deepEqual(board.shots.map(s => s.endSec), [2, 4, 6, 8]);
  for (const pair of fields) assert.ok(board.masterPrompt.includes(pair.split('=')[1]), pair);
  assert.doesNotMatch(board.masterPrompt, /NORD/);
});

test('a new photo alone cannot inherit the demo or trigger a paid request', async t => {
  const { load, manifest } = await localRun(t, ['--reference', 'mug.png', '--no-sample']);
  assert.equal(manifest.mode, 'dry-run');
  assert.doesNotMatch(await load('storyboard.json'), /NORD|collagen|bottle/i);
});

test('bad settings fail before generation', async () => {
  await assert.rejects(create(['--clip=', '--provider', 'gemini-veo']), /local file/);
  await assert.rejects(create(['--set', 'unknown=value']), /supported key/);
  await assert.rejects(create(['--duration', '0']), /Duration/);
  await assert.rejects(create(['--cover-time', '10']), /cover time/);
  await assert.rejects(create(['--provider', 'openai-sora']), /product photo/);
});
