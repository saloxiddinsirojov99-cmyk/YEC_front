import test from 'node:test';
import assert from 'node:assert/strict';
import {
  orthogonalizePath,
  simplifyPoints,
  smoothPoints,
  type PointPx,
} from './room-plan-touch.ts';

/** Finger-drawn rectangle with ±6 px hand tremor and extra samples. */
function jitteryRectangle(w: number, h: number, close = true): PointPx[] {
  const pts: PointPx[] = [];
  const push = (x: number, y: number, jitter = 0) =>
    pts.push({ x: x + jitter, y: y + (jitter ? -jitter / 2 : 0) });
  for (let x = 0; x <= w; x += 10) push(x, 0, Math.sin(x / 13) * 6);
  for (let y = 10; y <= h; y += 10) push(w, y, Math.cos(y / 11) * 6);
  for (let x = w - 10; x >= (close ? 0 : 40); x -= 10) push(x, h, Math.sin(x / 17) * 6);
  if (close) {
    for (let y = h - 10; y >= 0; y -= 10) push(0, y, Math.cos(y / 9) * 6);
  }
  return pts;
}

test('smoothing + simplification remove tremor and redundant points', () => {
  const raw = jitteryRectangle(280, 160);
  const smooth = smoothPoints(raw, 2);
  const simplified = simplifyPoints(smooth, 5);
  assert.ok(simplified.length < raw.length / 5, `expected strong simplification, got ${simplified.length} vs ${raw.length}`);
  assert.deepEqual(simplified[0], raw[0]);
});

test('jittery finger rectangle becomes 4 clean orthogonal closed walls in px', () => {
  const path = orthogonalizePath(jitteryRectangle(280, 160));
  assert.equal(path.closed, true);
  assert.equal(path.snappedToStart, true);
  assert.equal(path.autoClosedGapPx, 0);
  assert.deepEqual(path.walls.map((w) => w.dir), ['R', 'D', 'L', 'U']);
  const lengths = path.walls.map((w) => Math.round(w.lengthPx));
  assert.ok(Math.abs(lengths[0] - 280) <= 12, `top wall ${lengths[0]}px`);
  assert.ok(Math.abs(lengths[1] - 160) <= 12, `right wall ${lengths[1]}px`);
  assert.ok(Math.abs(lengths[2] - 280) <= 12, `bottom wall ${lengths[2]}px`);
  assert.ok(Math.abs(lengths[3] - 160) <= 12, `left wall ${lengths[3]}px`);
  assert.deepEqual(path.walls[0].from, path.walls[path.walls.length - 1].to);
  // No cm values are produced — lengths stay in px for the user to confirm.
  for (const w of path.walls) {
    assert.equal(typeof w.lengthPx, 'number');
    assert.equal('lengthCm' in w, false);
  }
});

test('open finger stroke is automatically closed and reports the connector gap', () => {
  const path = orthogonalizePath(jitteryRectangle(240, 140, false));
  assert.equal(path.closed, true);
  assert.equal(path.snappedToStart, false);
  assert.ok(path.autoClosedGapPx > 20);
  assert.deepEqual(path.walls[0].from, path.walls[path.walls.length - 1].to);
  assert.ok(path.walls.length >= 5);
});

test('orthogonalized touch contour feeds the same closure/area geometry', () => {
  const path = orthogonalizePath(jitteryRectangle(280, 160));
  assert.equal(path.closed, true);
  assert.equal(path.walls.reduce((s, w) => (w.dir === 'R' ? s + w.lengthPx : w.dir === 'L' ? s - w.lengthPx : s), 0) < 12, true);
  assert.equal(path.walls.reduce((s, w) => (w.dir === 'D' ? s + w.lengthPx : w.dir === 'U' ? s - w.lengthPx : s), 0) < 12, true);
});

/** Sample a polyline chain with finger tremor, like CDP touchMove events. */
function sampleChain(vertices: PointPx[], step = 8, jitter = 2.5): PointPx[] {
  const pts: PointPx[] = [];
  for (let i = 0; i < vertices.length - 1; i++) {
    const a = vertices[i];
    const b = vertices[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      pts.push({
        x: a.x + (b.x - a.x) * t + Math.sin((pts.length + 1) * 0.7) * jitter,
        y: a.y + (b.y - a.y) * t + Math.cos((pts.length + 1) * 0.5) * jitter,
      });
    }
  }
  pts.push(vertices[vertices.length - 1]);
  return pts;
}

test('phone stroke with start/end tremor hooks produces 4 clean walls, not ↑27 ↓33 ←3', () => {
  // Exact 7-wall chain observed on 390x844: ↑27, →238, ↓151, ←235, ↑156, ↓33, ←3
  const observedChain: PointPx[] = [
    { x: 0, y: 27 },
    { x: 0, y: 0 },
    { x: 238, y: 0 },
    { x: 238, y: 151 },
    { x: 3, y: 151 },
    { x: 3, y: -5 },
    { x: 3, y: 28 },
    { x: 0, y: 28 },
  ];
  const path = orthogonalizePath(sampleChain(observedChain), { closeSnapPx: 28 });
  assert.equal(path.closed, true);
  assert.deepEqual(path.walls.map((w) => w.dir), ['R', 'D', 'L', 'U']);
  assert.ok(path.walls.every((w) => w.lengthPx >= 120), 'no tiny tremor walls remain');
  // Closing snap absorbs up to closeSnapPx (28 px) of start/end pixel jitter.
  assert.ok(Math.abs(path.walls[0].lengthPx - 238) <= 28, `top wall ${path.walls[0].lengthPx}`);
  assert.ok(Math.abs(path.walls[1].lengthPx - 151) <= 15, `right wall ${path.walls[1].lengthPx}`);
  assert.ok(Math.abs(path.walls[0].lengthPx - path.walls[2].lengthPx) < 1);
  assert.ok(Math.abs(path.walls[1].lengthPx - path.walls[3].lengthPx) < 1);
});

test('real short wall (~50 sm, ~25 px on phone) is not filtered out as jitter', () => {
  // 240x150 rectangle with a genuine 25 px step (representing a 50 cm short wall)
  const steppedChain: PointPx[] = [
    { x: 0, y: 0 },
    { x: 180, y: 0 },
    { x: 180, y: 25 },
    { x: 240, y: 25 },
    { x: 240, y: 150 },
    { x: 0, y: 150 },
    { x: 0, y: 0 },
  ];
  const path = orthogonalizePath(sampleChain(steppedChain), { closeSnapPx: 28 });
  assert.equal(path.closed, true);
  assert.deepEqual(path.walls.map((w) => w.dir), ['R', 'D', 'R', 'D', 'L', 'U']);
  // Real 25 px short wall survives tremor filtering (not dropped as jitter).
  assert.ok(path.walls[1].lengthPx >= 18 && path.walls[1].lengthPx <= 28,
    `short wall length ${path.walls[1].lengthPx} px`);
});

test('390x844 phone snap (22 px) still removes U27/D33/L3 hooks from the 7-wall chain', () => {
  const observedChain: PointPx[] = [
    { x: 0, y: 27 },
    { x: 0, y: 0 },
    { x: 238, y: 0 },
    { x: 238, y: 151 },
    { x: 3, y: 151 },
    { x: 3, y: -5 },
    { x: 3, y: 28 },
    { x: 0, y: 28 },
  ];
  const path = orthogonalizePath(sampleChain(observedChain), { closeSnapPx: 22 });
  assert.equal(path.closed, true);
  assert.deepEqual(path.walls.map((w) => w.dir), ['R', 'D', 'L', 'U']);
});

test('large 1500x1000 sm room drawn on phone preserves its 50 sm short wall', () => {
  // 0.2 px per cm on a ~300x200 px phone canvas: 50 cm ~ 10 px step.
  const scale = 0.2;
  const chain: PointPx[] = [
    { x: 0, y: 0 },
    { x: 750 * scale, y: 0 },
    { x: 750 * scale, y: 50 * scale },
    { x: 1500 * scale, y: 50 * scale },
    { x: 1500 * scale, y: 1000 * scale },
    { x: 0, y: 1000 * scale },
    { x: 0, y: 0 },
  ];
  const path = orthogonalizePath(sampleChain(chain, 6, 2), {
    closeSnapPx: Math.max(28, Math.min(300, 200) * 0.12),
  });
  assert.equal(path.closed, true);
  assert.deepEqual(path.walls.map((w) => w.dir), ['R', 'D', 'R', 'D', 'L', 'U']);
  // 50 sm ~ 10 px with +/-2 px finger tremor: preserved as a real short wall,
  // not deleted as jitter (smoothing shrinks it slightly, ~6-13 px).
  assert.ok(path.walls[1].lengthPx >= 5 && path.walls[1].lengthPx <= 13,
    `50 sm (~10 px) short wall became ${path.walls[1].lengthPx} px`);
});

for (const zoom of [0.5, 1, 2, 3]) {
  test(`real 50 sm short wall survives at zoom ${zoom}x`, () => {
    // 50 sm ~ 25 px at 1x screen scale; zoom changes its pixel length only.
    const shortPx = 25 * zoom;
    const w = 240 * zoom;
    const h = 150 * zoom;
    const chain: PointPx[] = [
      { x: 0, y: 0 },
      { x: w * 0.75, y: 0 },
      { x: w * 0.75, y: shortPx },
      { x: w, y: shortPx },
      { x: w, y: h },
      { x: 0, y: h },
      { x: 0, y: 0 },
    ];
    const path = orthogonalizePath(sampleChain(chain, Math.max(4, 8 * zoom), 2.5 * zoom), {
      closeSnapPx: Math.max(28, Math.min(w, h) * 0.12),
    });
    assert.equal(path.closed, true);
    assert.deepEqual(path.walls.map((x) => x.dir), ['R', 'D', 'R', 'D', 'L', 'U']);
    const short = path.walls[1];
    assert.ok(short.lengthPx >= shortPx * 0.7 && short.lengthPx <= shortPx * 1.2,
      `zoom ${zoom}: short wall ${short.lengthPx} px vs expected ${shortPx} px`);
  });
}
