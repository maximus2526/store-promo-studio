import test from 'node:test';
import assert from 'node:assert/strict';
import { frameSamples } from '../src/render/video.js';

const shooter = (frames) => {
  const calls = [];
  return { calls, shoot: async (k) => (calls.push(k), Buffer.from(frames[k])) };
};

test('a still shutter takes two samples and reuses them', async () => {
  const s = shooter(['x', 'x', 'x', 'x']);
  const r = await frameSamples(s.shoot, 4);
  assert.equal(r.still, true);
  assert.deepEqual(s.calls, [0, 3]);
  assert.equal(r.frames.length, 4);
  assert.ok(r.frames.every((b) => b.toString() === 'x'));
});

test('a moving shutter samples every sub-frame in order', async () => {
  const s = shooter(['a', 'b', 'c', 'd']);
  const r = await frameSamples(s.shoot, 4);
  assert.equal(r.still, false);
  assert.deepEqual(s.calls, [0, 3, 1, 2]);
  assert.deepEqual(r.frames.map(String), ['a', 'b', 'c', 'd']);
});

test('without motion blur there is one sample', async () => {
  const s = shooter(['a']);
  const r = await frameSamples(s.shoot, 1);
  assert.deepEqual(r.frames.map(String), ['a']);
  assert.deepEqual(s.calls, [0]);
});
