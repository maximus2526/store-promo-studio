import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { normaliseJob, candidates, isTransient, runJob, PROVIDERS } from '../src/generate/index.js';
import { LOOKS, MOVES, buildPrompt, expandPrompts, shotList, autoMove } from '../src/generate/prompts.js';
import { fitArgs, kenburnsArgs, tileArgs, gridArgs, contactSheet } from '../src/generate/fit.js';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const noKeys = Object.fromEntries(['openai', 'google', 'stability', 'replicate', 'fal', 'runway', 'luma', 'comfyui', 'a1111', 'custom'].map((k) => [k, '']));

test('looks and moves are complete and applied to the prompt', () => {
  for (const [k, l] of Object.entries(LOOKS)) assert.ok(l.label && l.add && l.negative, k);
  for (const [k, m] of Object.entries(MOVES)) assert.ok(m.label && m.add && m.zoom.length === 2 && m.pan.length === 2, k);
  const b = buildPrompt({ prompt: 'a candle', look: 'macro', negative: 'people', move: 'orbit' });
  assert.match(b.prompt, /^a candle, .*macro.*orbits/);
  assert.match(b.negative, /^people, /);
  assert.deepEqual(buildPrompt({ prompt: 'x' }), { prompt: 'x', negative: undefined });
  assert.throws(() => buildPrompt({ prompt: 'x', look: 'nope' }), /unknown look/);
  assert.throws(() => buildPrompt({ prompt: 'x', move: 'nope' }), /unknown move/);
});

test('expandPrompts splits on newlines and " | ", skipping comments', () => {
  assert.deepEqual(expandPrompts('a | b\n\n# skip\n  c  '), ['a', 'b', 'c']);
  assert.deepEqual(expandPrompts(undefined), []);
});

test('normaliseJob: auto provider, fallback list, fit and retries are validated', () => {
  const j = normaliseJob({ kind: 'image', prompt: 'x', fallback: 'fal, replicate', fit: 'reels', retries: '9' });
  assert.equal(j.provider, 'auto');
  assert.deepEqual(j.fallback, ['fal', 'replicate']);
  assert.equal(j.retries, 5);
  assert.throws(() => normaliseJob({ kind: 'image', prompt: 'x', fallback: 'nope' }), /unknown fallback/);
  assert.throws(() => normaliseJob({ kind: 'image', prompt: 'x', fit: 'wide' }), /unknown fit/);
  assert.throws(() => normaliseJob({ kind: 'image', prompt: 'x', look: 'nope' }), /unknown look/);
  assert.throws(() => normaliseJob({ kind: 'video', provider: 'openai', prompt: 'x' }), /does not do video/);
  assert.equal(normaliseJob({ kind: 'video', provider: 'kenburns', image: 'a.png', move: 'orbit' }).prompt, 'orbit clip');
});

test('auto provider: keys first, kenburns only with a still, local servers only when configured', () => {
  assert.deepEqual(candidates({ kind: 'image' }, noKeys), []);
  assert.deepEqual(candidates({ kind: 'video' }, noKeys), []);
  assert.deepEqual(candidates({ kind: 'video', image: 'a.png' }, noKeys), ['kenburns']);
  assert.deepEqual(candidates({ kind: 'image' }, { ...noKeys, replicate: 'r8', openai: 'sk' }), ['openai', 'replicate']);
  assert.deepEqual(candidates({ kind: 'video', image: 'a.png' }, { ...noKeys, fal: 'k', comfyui: 'http://x' }), ['fal', 'comfyui', 'kenburns']);
  assert.deepEqual(candidates({ kind: 'image' }, { ...noKeys, a1111: 'http://x' }), ['a1111']);
});

test('transient errors are recognised', () => {
  for (const m of ['POST x → 429: slow down', 'fetch failed', 'request timed out', 'HTTP 503']) assert.ok(isTransient(new Error(m)), m);
  for (const m of ['POST x → 401: bad key', 'unknown provider']) assert.ok(!isTransient(new Error(m)), m);
});

test('runJob retries transient errors, then falls back to the next provider', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'sps-gen-'));
  const real = { ...PROVIDERS.openai };
  const calls = [];
  const fake = (name, fn) => (PROVIDERS[name] = { ...PROVIDERS[name], run: async (job) => (calls.push([name, job.prompt, job.negative]), fn()) });
  const saved = { openai: PROVIDERS.openai, fal: PROVIDERS.fal };
  try {
    let n = 0;
    fake('openai', () => {
      if (++n < 3) throw new Error('429 rate limit');
      return [{ b64: Buffer.from('png').toString('base64'), ext: 'png' }];
    });
    const log = () => {};
    const files = await runJob(normaliseJob({ provider: 'openai', kind: 'image', prompt: 'p', look: 'studio-white' }), { outDir: dir, root: dir, log, sleep: async () => {} });
    assert.equal(files.length, 1);
    assert.equal(calls.length, 3, 'two retries');
    assert.match(calls[0][1], /^p, .*white background/);
    assert.match(calls[0][2], /colour cast/);
    const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.items[0].look, 'studio-white');

    calls.length = 0;
    fake('openai', () => {
      throw new Error('401 invalid key');
    });
    fake('fal', () => [{ b64: Buffer.from('png').toString('base64'), ext: 'png' }]);
    const f2 = await runJob(normaliseJob({ provider: 'openai', fallback: 'fal', kind: 'image', prompt: 'q' }), { outDir: dir, root: dir, log, sleep: async () => {} });
    assert.deepEqual(calls.map((c) => c[0]), ['openai', 'fal'], 'a permanent error is not retried');
    assert.match(path.basename(f2[0]), /-fal-image-/);

    fake('fal', () => {
      throw new Error('500 boom');
    });
    await assert.rejects(runJob(normaliseJob({ provider: 'openai', fallback: 'fal', kind: 'image', prompt: 'r', retries: 0 }), { outDir: dir, root: dir, log, sleep: async () => {} }), /all providers failed[\s\S]*openai[\s\S]*fal/);
  } finally {
    Object.assign(PROVIDERS, saved, { openai: saved.openai });
    void real;
    await rm(dir, { recursive: true, force: true });
  }
});

test('runJob with auto and nothing configured explains what to do', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'sps-gen-'));
  const keep = { ...process.env };
  for (const k of ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'STABILITY_API_KEY', 'REPLICATE_API_TOKEN', 'FAL_KEY', 'RUNWAYML_API_SECRET', 'LUMAAI_API_KEY', 'COMFYUI_URL', 'A1111_URL', 'GEN_ENDPOINT']) delete process.env[k];
  try {
    await assert.rejects(runJob(normaliseJob({ kind: 'video', prompt: 'x' }), { outDir: dir, root: dir, log: () => {} }), /no provider is ready for video.*kenburns/);
  } finally {
    Object.assign(process.env, keep);
    await rm(dir, { recursive: true, force: true });
  }
});

test('ffmpeg argument builders', () => {
  const fit = fitArgs({ input: 'a.png', output: 'b.png', width: 1080, height: 1920 });
  assert.match(fit.join(' '), /scale=1080:1920:force_original_aspect_ratio=increase.*crop=1080:1920/);
  assert.ok(fit.includes('-frames:v'));
  assert.ok(fitArgs({ input: 'a.mp4', output: 'b.mp4', width: 1080, height: 1080, video: true }).includes('libx264'));
  assert.throws(() => fitArgs({ input: 'a', output: 'b', width: 0, height: 1 }), /required/);
  const kb = kenburnsArgs({ input: 'a.png', output: 'b.mp4', width: 1080, height: 1920, seconds: 4, fps: 30, move: 'pan-left' });
  assert.match(kb.join(' '), /zoompan=.*d=120:s=1080x1920:fps=30/);
  assert.equal(kb[kb.indexOf('-frames:v') + 1], '120');
  assert.throws(() => kenburnsArgs({ input: 'a', output: 'b', width: 2, height: 2, move: 'spin' }), /unknown move/);
});

test('kenburns turns a still into a clip and --fit crops to the format (real ffmpeg)', { skip: !hasFfmpeg }, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'sps-gen-'));
  try {
    const img = path.join(dir, 'in.png');
    assert.equal(spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=800x800', '-frames:v', '1', img]).status, 0);
    const files = await runJob(normaliseJob({ provider: 'kenburns', kind: 'video', image: img, duration: 1, aspect: '9:16', move: 'orbit', fit: 'reels' }), { outDir: path.join(dir, 'gen'), root: dir, log: () => {} });
    assert.equal(files.length, 1);
    const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_frames', '-of', 'csv=p=0', files[0]]).stdout.toString().trim();
    assert.match(probe, /^1080,1920,/);
    assert.ok((await readdir(path.join(dir, 'gen', 'raw'))).length === 1, 'the original is kept in raw/');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('shotList gives distinct looks for a subject; autoMove cycles', () => {
  const shots = shotList('Kuro shears', 5);
  assert.equal(shots.length, 5);
  assert.equal(new Set(shots.map((x) => x.look)).size, 5);
  for (const x of shots) {
    assert.ok(LOOKS[x.look]);
    assert.match(x.prompt, /Kuro shears/);
    buildPrompt(x); // every look resolves
  }
  assert.equal(shotList('x', 99).length, 8);
  assert.equal(shotList('x', 0).length, 4, 'a zero count falls back to 4');
  assert.throws(() => shotList('  '), /no subject/);
  assert.equal(autoMove(0), 'push-in');
  assert.ok(MOVES[autoMove(7)]);
});

test('review sheet: tile/grid builders and a real sheet with a padded last row', async (t) => {
  assert.deepEqual(tileArgs({ input: 'a.mp4', output: 't.png', tile: 200, at: 1.5 }).slice(0, 2), ['-ss', '1.5']);
  assert.match(tileArgs({ input: 'a.png', output: 't.png' }).join(' '), /force_original_aspect_ratio=decrease.*pad=360:360/);
  assert.match(gridArgs({ list: 'l.txt', output: 's.jpg', cols: 3, rows: 2 }).join(' '), /tile=3x2/);
  if (!hasFfmpeg) return t.skip('no ffmpeg');
  const dir = await mkdtemp(path.join(tmpdir(), 'sps-sheet-'));
  try {
    const files = [];
    for (const [i, size] of ['640x360', '360x640', '400x400'].entries()) {
      const f = path.join(dir, `${i}.png`);
      spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=size=${size}`, '-frames:v', '1', f]);
      files.push(f);
    }
    const out = await contactSheet(files, path.join(dir, 'sheet.jpg'), { tile: 100, cols: 2 });
    const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', out]).stdout.toString().trim();
    assert.equal(probe, '224,224', '2×2 tiles of 100 px + 8 px padding + 2×8 px margin');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
