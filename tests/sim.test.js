import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEgideCore } from '../src/egide/core.js';

const make = () => createEgideCore({ persist: false, prefillTicks: 300 });
const run = (core, n, fn) => { for (let i = 0; i < n; i += 1) { core.__tick(); fn?.(i); } };

// expose a manual tick for tests
function withTick(core) {
  // start/stop uses setInterval; tests drive ticks synchronously instead
  core.__tick = () => { core.simulateExceedance.__engine?.tick(); };
  return core;
}

test('a full museum day stays mostly normal and values are smooth', () => {
  const core = make();
  const o2 = core.series('o2');
  const levels = core.levels();
  assert.ok(Object.values(levels).every((l) => l === 0), `unexpected levels ${JSON.stringify(levels)}`);
  // no jumps: consecutive O2 samples differ by < 2 ppm in normal operation
  for (let i = 1; i < o2.length; i += 1) assert.ok(Math.abs(o2[i] - o2[i - 1]) < 2);
});
