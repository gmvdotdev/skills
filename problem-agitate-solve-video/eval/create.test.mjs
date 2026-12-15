import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { create } from '../scripts/create.mjs';
import { buildStoryboard } from '../scripts/storyboard.mjs';

const spec = JSON.parse(await readFile(new URL('eval.json', import.meta.url)));
const sample = fileURLToPath(new URL('../assets/sample-preview.mp4', import.meta.url));
const env = { VIDEO_API_KEY: 'dummy-pas-secret-6758', VIDEO_API_BASE_URL: 'https://pas-offline.invalid/v1' };
const sensitive = /pas-secret|pas-offline/;
const drink = /mora|yuzu|white tea|soda|organic sugar|theanine|12-pack|condensation|tonic|crushed ice|bottle/i;
const copy = {
  brand: 'EMBER', productName: 'Cedar Candle',
  problem: 'Still working after dinner?',
  agitate: 'The laptop keeps calling.',
  solve: 'I light my EMBER candle.',
  cta: 'Shop the cedar collection.',
};
const custom = Object.entries(copy).flatMap(([key, value]) => ['--set', key + '=' + value]);

async function scratch(t) {
  const dir = await mkdtemp(join(tmpdir(), 'pas-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function offline(t, args) {
  const dir = await scratch(t);
  const requests = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  const logs = ['log', 'error', 'warn'].map(key => t.mock.method(console, key, () => {}));
  const result = await create([...args, '--out', dir], { env });
  assert.equal(requests.mock.callCount(), 0);
  for (const log of logs) assert.doesNotMatch(JSON.stringify(log.mock.calls.map(c => c.arguments)), sensitive);
  const load = name => readFile(join(dir, name), 'utf8');
  const files = await readdir(dir);
  for (const name of files) {
    const bytes = await readFile(join(dir, name));
    assert.ok(!bytes.includes('pas-secret') && !bytes.includes('pas-offline'), name);
  }
  assert.deepEqual(JSON.parse(await load('video-receipt.json')), result);
  assert.deepEqual(JSON.parse(await load('manifest.json')), result);
  return { result, dir, files, load };
}

test('dry-run with credentials stays offline and preserves the reviewed sample', async t => {
  const { result, dir, load } = await offline(t, [...spec.createArgs, '--provider', 'openai-compatible', '--reference', 'mora-drink.png']);
  assert.equal(result.mode, 'dry-run');
  assert.equal(result.source, 'sample');
  for (const assertion of spec.assertions) {
    assert.equal(assertion.kind, 'exists');
    const info = await stat(join(dir, assertion.file));
    assert.ok(info.isFile() && info.size > 0, assertion.file);
  }
  const video = await readFile(join(dir, 'hover.mp4'));
  assert.ok(video.equals(await readFile(sample)));
  assert.ok(video.indexOf('moov') > 0 && video.indexOf('moov') < video.indexOf('mdat'));
  const v = result.hover;
  assert.deepEqual([v.codec, v.pixFmt, v.width, v.height, v.rFps, v.avgFps, v.nbFrames, v.durationSec],
    ['h264', 'yuv420p', 720, 1280, 24, 24, 240, 10]);
  assert.deepEqual([v.audioCodec, v.audioChannels, v.audioSampleRate], ['aac', 2, 48000]);
  assert.ok(v.bytes <= 2500000 && result.cover.bytes <= 120000 && result.poster.bytes <= 120000);
  const board = JSON.parse(await load('storyboard.json'));
  assert.deepEqual(board.shots.map(s => [s.id, s.startSec, s.endSec]), [
    ['problem', 0, 2.4], ['agitate', 2.4, 5], ['solve', 5, 7.8], ['proof-cta', 7.8, 10],
  ]);
  assert.match(board.masterPrompt, /MORA Botanical Yuzu & White Tea Sparkling Tonic/);
  assert.equal(board.shots[3].proof, '15 cal · 2g organic sugar · 40mg L-Theanine');
  assert.match(await load('captions.srt'), /00:00:07,800 --> 00:00:10,000\nTry the 12-pack/);
});

test('local MP4 wins over a paid provider and dummy credentials', async t => {
  const { result, load, files } = await offline(t, ['--clip', sample, '--provider', 'openai-compatible', ...custom]);
  assert.equal(result.mode, 'local-clip');
  assert.equal(result.hover.nbFrames, 240);
  assert.equal(result.hover.audioChannels, 2);
  assert.ok(!files.includes('raw-clip.mp4'));
  for (const file of ['storyboard.json', 'prompt-pack.json', 'captions.srt']) assert.doesNotMatch(await load(file), drink);
});

test('another SKU replaces all four beats, the visual anchor and captions', async t => {
  const { load, files, result } = await offline(t, ['--dry-run', '--reference', 'candle.png', '--set', ...custom.filter(arg => arg !== '--set')]);
  assert.equal(result.mode, 'dry-run');
  assert.equal(result.source, null);
  assert.ok(!files.some(name => name.endsWith('.mp4')));
  for (const file of files) assert.doesNotMatch(await load(file), drink);
  const board = JSON.parse(await load('prompt-pack.json'));
  assert.deepEqual(board.shots.map(s => s.voiceover), [copy.problem, copy.agitate, copy.solve, copy.cta]);
  assert.match(board.masterPrompt, /EMBER Cedar Candle/);
  for (const line of board.shots.map(s => s.voiceover)) assert.ok(board.masterPrompt.includes(line));
  assert.equal(board.shots[3].proof, '');
});

test('a single override or new reference clears demo facts even without a provider flag', async t => {
  assert.doesNotMatch(JSON.stringify(buildStoryboard({ overrides: { brand: 'SOLA' } })), drink);
  const { load, result } = await offline(t, ['--media', 'product=serum.png']);
  assert.equal(result.mode, 'dry-run');
  assert.doesNotMatch(await load('storyboard.json'), drink);
});

test('plan-only mode retains custom proof and scales the cuts', async t => {
  const { load, result } = await offline(t, ['--dry-run', '--no-sample', '--duration=8', '--set', 'proof=Cotton wick', ...custom]);
  assert.equal(result.source, null);
  const board = JSON.parse(await load('storyboard.json'));
  assert.deepEqual(board.shots.map(s => s.endSec), [1.92, 4, 6.24, 8]);
  assert.equal(board.shots[3].proof, 'Cotton wick');
});

test('a failed provider request never exposes private response details or retries', async t => {
  const out = await scratch(t);
  const photo = join(out, 'photo.png');
  await writeFile(photo, 'dummy image');
  const requests = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error(env.VIDEO_API_KEY + ' ' + env.VIDEO_API_BASE_URL);
  });
  await assert.rejects(create(['--reference', photo, '--provider', 'openai-compatible', '--out', out, ...custom], { env }),
    error => /Video generation failed/.test(error.message) && !sensitive.test(error.message));
  assert.equal(requests.mock.callCount(), 1);
  for (const file of await readdir(out)) assert.doesNotMatch(await readFile(join(out, file), 'utf8'), sensitive);
});

test('invalid settings and disguised playlists fail before generation', async t => {
  const requests = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'));
  const path = join(await scratch(t), 'bad.mp4');
  await writeFile(path, '#EXTM3U\n');
  await assert.rejects(create(['--clip', path, '--provider', 'openai-compatible'], { env }), /local MP4/);
  await assert.rejects(create(['--clip=', '--provider', 'openai-compatible'], { env }), /local MP4/);
  await assert.rejects(create(['--set', 'unknown=123']), /supported key/);
  await assert.rejects(create(['--provider', 'openai-compatible'], { env }), /product photo/);
  await assert.rejects(create(['--duration=0']), /Duration/);
  await assert.rejects(create(['--cover-time=10']), /cover time/);
  assert.equal(requests.mock.callCount(), 0);
});
