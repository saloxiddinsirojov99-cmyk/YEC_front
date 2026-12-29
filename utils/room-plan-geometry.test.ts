import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDiagramViewBox, buildPreviewDiagram } from './room-plan-diagram.ts';
import { formatWallLengthLabel, resolveAutoDimensions, resolvePreviewGeometry } from './room-plan-geometry.ts';

/**
 * Synthetic reproduction of the reported screen:
 * 7 short walls of 50 cm + one 100 cm wall -> residual (-50, 300), area not computed.
 * (The exact wall list from the screenshot was not available; these are the
 * directions/lengths that produce the reported residual and short-wall list.)
 */
const closureBugWalls = [
  { dir: 'R' as const, length: 50 },
  { dir: 'D' as const, length: 50 },
  { dir: 'D' as const, length: 50 },
  { dir: 'D' as const, length: 50 },
  { dir: 'D' as const, length: 50 },
  { dir: 'D' as const, length: 50 },
  { dir: 'D' as const, length: 50 },
  { dir: 'L' as const, length: 100 },
];

test('closure failure (-50, 300) with 7 short 50 cm walls pinpoints the wall and keeps area 0', () => {
  const geometry = resolvePreviewGeometry(closureBugWalls);
  assert.equal(geometry.areaM2, 0);
  assert.equal(geometry.error?.code, 'NOT_CLOSED');
  assert.equal(geometry.error?.residualDxCm, -50);
  assert.equal(geometry.error?.residualDyCm, 300);
  assert.ok(geometry.error?.suspectWallSeqs?.includes(8));
  assert.match(geometry.error?.message ?? '', /Devor 8/);
  assert.deepEqual(geometry.walls.at(-1)?.to, { x: -50, y: 300 });

  const diagram = buildPreviewDiagram(closureBugWalls);
  assert.equal(diagram.areaM2, 0);
  assert.equal(diagram.diagnostic?.code, 'NOT_CLOSED');
  assert.equal(diagram.shortWalls.length, 7);
  assert.ok(diagram.shortWalls.every((s) => s.lengthCm === 50));
  const expectedSegments = geometry.walls.map((w) => ({
    seq: w.seq,
    dir: w.dir,
    lengthCm: w.lengthCm,
    computed: w.computed,
    from: w.from,
    to: w.to,
  }));
  assert.deepEqual(diagram.wallSegments, expectedSegments);
});

test('diagram, labels and area all use the same resolved geometry when the last wall is computed', () => {
  const walls = [
    { dir: 'R' as const, length: 600 },
    { dir: 'D' as const, length: 50 },
    { dir: 'R' as const, length: 300 },
    { dir: 'D' as const, length: 28 },
    { dir: 'R' as const, length: 100 },
    { dir: 'D' as const, length: 300 },
    { dir: 'L' as const, length: 1000 },
    { dir: 'U' as const, length: null },
  ];
  const geometry = resolvePreviewGeometry(walls);
  assert.equal(geometry.error, null);
  assert.equal(geometry.areaM2, 35.52);
  assert.deepEqual(geometry.walls[7], {
    seq: 8,
    dir: 'U',
    lengthCm: 378,
    computed: true,
    dx: 0,
    dy: -378,
    from: { x: 0, y: 378 },
    to: { x: 0, y: 0 },
  });

  const diagram = buildPreviewDiagram(walls);
  assert.equal(diagram.areaM2, geometry.areaM2);
  assert.equal(diagram.diagnostic, null);
  assert.deepEqual(diagram.polygon, geometry.polygon);
  assert.equal(diagram.wallLabels[7].text, '378 (hisoblangan)');
  assert.equal(diagram.wallLabels[7].wallSeq, 8);
  assert.equal(diagram.wallLabels[7].computed, true);
  assert.equal(diagram.wallLabels[7].short, false);
  assert.match(diagram.wallLabels[7].text, /^378/);
});

test('invalid direction reports the wall instead of crashing, and unknown lengths are never guessed', () => {
  const badDir = resolvePreviewGeometry([
    { dir: 'R' as any, length: 400 },
    { dir: 'S' as any, length: null },
    { dir: 'L' as any, length: 400 },
    { dir: 'U' as any, length: 300 },
  ]);
  assert.equal(badDir.error?.code, 'INVALID_DIR');
  assert.equal(badDir.error?.wallSeq, 2);
  assert.equal(badDir.areaM2, 0);

  const twoMissing = resolvePreviewGeometry([
    { dir: 'R' as const, length: 400 },
    { dir: 'D' as const, length: null },
    { dir: 'L' as const, length: 400 },
    { dir: 'U' as const, length: null },
  ]);
  assert.equal(twoMissing.error?.code, 'MISSING_DIMENSIONS');
  assert.deepEqual(twoMissing.error?.suspectWallSeqs, [2, 4]);
  assert.equal(twoMissing.areaM2, 0);
});

test('resolveAutoDimensions balances one unknown per axis (R=L, D=U) and never guesses two', () => {
  // Step room with bottom = 227 cm unknown and left = 21 cm unknown.
  const walls = [
    { dir: 'R' as const, length: 100 },
    { dir: 'D' as const, length: 50 },
    { dir: 'L' as const, length: null },
    { dir: 'U' as const, length: null },
  ];
  const a = resolveAutoDimensions(walls);
  assert.equal(a.error, null);
  assert.deepEqual(a.computedSeqs, [3, 4]);
  assert.equal(a.walls[3].length, 50); // U = D
  assert.equal(a.walls[2].length, 100); // L = R

  // Sum-balanced step: two R walls total 300, one L unknown -> 300;
  // two D walls total 227, one U unknown -> 227.
  const stepped = [
    { dir: 'R' as const, length: 200 },
    { dir: 'D' as const, length: 50 },
    { dir: 'R' as const, length: 100 },
    { dir: 'D' as const, length: 177 },
    { dir: 'L' as const, length: null },
    { dir: 'U' as const, length: null },
  ];
  const s = resolveAutoDimensions(stepped);
  assert.equal(s.error, null);
  assert.deepEqual(s.computedSeqs, [5, 6]);
  assert.equal(s.walls[4].length, 300); // chap = 200 + 100 (R=L)
  assert.equal(s.walls[5].length, 227); // pastki yig‘indi = 50 + 177 (D=U)

  // Change another wall -> auto value recomputes from new sums.
  const changed = stepped.map((w, i) => i === 3 ? { ...w, length: 100 } : w);
  assert.equal(resolveAutoDimensions(changed).walls[5].length, 150);

  // Two unknowns on the same axis: never guess.
  const twoUnknown = resolveAutoDimensions([
    { dir: 'R' as const, length: 200 },
    { dir: 'D' as const, length: 50 },
    { dir: 'L' as const, length: null },
    { dir: 'L' as const, length: null },
    { dir: 'U' as const, length: 50 },
  ]);
  assert.equal(twoUnknown.error?.code, 'MISSING_DIMENSIONS');
  assert.deepEqual(twoUnknown.error?.suspectWallSeqs, [3, 4]);

  // Computed zero or negative -> explicit error.
  const invalid = resolveAutoDimensions([
    { dir: 'R' as const, length: 100 },
    { dir: 'L' as const, length: 100 },
    { dir: 'D' as const, length: 50 },
    { dir: 'L' as const, length: null },
  ]);
  assert.equal(invalid.error?.code, 'INVALID_LENGTH');
  assert.equal(invalid.error?.wallSeq, 4);
});

test('strict mode asks unknown dimensions and shows closure sum differences without auto-correcting', () => {
  assert.equal(formatWallLengthLabel(null), '? sm');
  assert.equal(formatWallLengthLabel(undefined), '? sm');
  assert.equal(formatWallLengthLabel(350), '350 sm');

  const missing = resolvePreviewGeometry([
    { dir: 'R' as const, length: 700 },
    { dir: 'D' as const, length: 350 },
    { dir: 'L' as const, length: null },
    { dir: 'U' as const, length: 350 },
  ], { strict: true });
  assert.equal(missing.error?.code, 'MISSING_DIMENSIONS');
  assert.deepEqual(missing.error?.suspectWallSeqs, [3]);
  assert.equal(missing.areaM2, 0);

  // 700 vs 650 horizontal: no auto-computation, show sums and ask user.
  const mismatch = resolvePreviewGeometry([
    { dir: 'R' as const, length: 700 },
    { dir: 'D' as const, length: 350 },
    { dir: 'L' as const, length: 650 },
    { dir: 'U' as const, length: 350 },
  ], { strict: true });
  assert.equal(mismatch.error?.code, 'NOT_CLOSED');
  assert.equal(mismatch.error?.residualDxCm, 50);
  assert.equal(mismatch.error?.residualDyCm, 0);
  assert.match(mismatch.error?.message ?? '', /o‘ng 700 sm vs chap 650 sm \(farq 50 sm\)/);
  assert.equal(mismatch.areaM2, 0);
});

test('large 1500 x 1000 sm room with a 50 sm short wall keeps the wall and area', () => {
  const walls = [
    { dir: 'R' as const, length: 750 },
    { dir: 'D' as const, length: 50 },
    { dir: 'R' as const, length: 750 },
    { dir: 'D' as const, length: 950 },
    { dir: 'L' as const, length: 1500 },
    { dir: 'U' as const, length: 1000 },
  ];
  const geometry = resolvePreviewGeometry(walls);
  assert.equal(geometry.error, null);
  assert.equal(geometry.closed, true);
  assert.equal(geometry.areaM2, 146.25);
  assert.deepEqual(
    { widthCm: geometry.vertices[4].x - geometry.vertices[0].x, heightCm: geometry.vertices[5].y - geometry.vertices[0].y },
    { widthCm: 1500, heightCm: 1000 },
  );
  const diagram = buildPreviewDiagram(walls);
  assert.deepEqual(diagram.shortWalls.map((s) => s.lengthCm), [50]);
  assert.equal(diagram.areaM2, geometry.areaM2);
});

test('self-intersecting contour does not compute area', () => {
  const crossed = resolvePreviewGeometry([
    { dir: 'R' as const, length: 400 },
    { dir: 'D' as const, length: 400 },
    { dir: 'L' as const, length: 600 },
    { dir: 'U' as const, length: 600 },
    { dir: 'R' as const, length: 600 },
    { dir: 'L' as const, length: 400 },
    { dir: 'D' as const, length: 200 },
  ]);
  assert.equal(crossed.error?.code, 'SELF_INTERSECTING');
  assert.equal(crossed.areaM2, 0);
});

test('700 x 350 and 600 x 300 rectangles: coordinates, closure, area and diagram labels', () => {
  for (const [w, h] of [[700, 350], [600, 300]]) {
    const walls = [
      { dir: 'R' as const, length: w },
      { dir: 'D' as const, length: h },
      { dir: 'L' as const, length: w },
      { dir: 'U' as const, length: h },
    ];
    const geometry = resolvePreviewGeometry(walls);
    assert.equal(geometry.error, null);
    assert.equal(geometry.closed, true);
    assert.equal(geometry.areaM2, (w * h) / 10000);
    assert.deepEqual(geometry.vertices, [
      { x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }, { x: 0, y: 0 },
    ]);

    const diagram = buildPreviewDiagram(walls);
    assert.equal(diagram.areaM2, geometry.areaM2);
    assert.equal(diagram.shortWalls.length, 0);
    assert.equal(diagram.wallLabels.length, 4);
    assert.deepEqual(diagram.wallLabels.map((l) => l.text), [`${w}`, `${h}`, `${w}`, `${h}`]);
    const vb = buildDiagramViewBox([], diagram.polygon, diagram.wallLabels);
    const [minX, minY, vbW, vbH] = vb.split(' ').map(Number);
    for (const l of diagram.wallLabels) {
      assert.ok(l.x > minX && l.x < minX + vbW && l.y > minY && l.y < minY + vbH);
    }
  }
});

test('computed last wall is resolved from closure and used by diagram and area', () => {
  const walls = [
    { dir: 'R' as const, length: 400 },
    { dir: 'D' as const, length: 300 },
    { dir: 'L' as const, length: 400 },
    { dir: 'U' as const, length: null },
  ];
  const geometry = resolvePreviewGeometry(walls);
  assert.equal(geometry.error, null);
  assert.deepEqual(geometry.computedSeqs, [4]);
  assert.equal(geometry.walls[3].lengthCm, 300);
  assert.equal(geometry.areaM2, 12);
  const diagram = buildPreviewDiagram(walls);
  assert.equal(diagram.wallLabels[3].text, '300 (hisoblangan)');
  assert.equal(diagram.areaM2, 12);
});

test('touch-drawn contour with jitter step and 50 cm short wall closes and stays consistent', () => {
  // Finger-drawn 700 x 350-ish contour with a small 50 cm step on the top/right edge.
  const touchWalls = [
    { dir: 'R' as const, length: 600 },
    { dir: 'D' as const, length: 50 },
    { dir: 'R' as const, length: 100 },
    { dir: 'D' as const, length: 300 },
    { dir: 'L' as const, length: 700 },
    { dir: 'U' as const, length: 350 },
  ];
  const geometry = resolvePreviewGeometry(touchWalls);
  assert.equal(geometry.error, null);
  assert.deepEqual(geometry.vertices, [
    { x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 50 },
    { x: 700, y: 50 }, { x: 700, y: 350 }, { x: 0, y: 350 }, { x: 0, y: 0 },
  ]);
  assert.equal(geometry.areaM2, 24); // 600*50 + 700*300 = 240000 cm²
  const diagram = buildPreviewDiagram(touchWalls);
  assert.equal(diagram.areaM2, geometry.areaM2);
  assert.deepEqual(diagram.shortWalls.map((s) => s.lengthCm), [50]);
  assert.equal(diagram.closed, true);

  // Same touch contour with a 10 cm closing error: no area, exact wall highlighted.
  const badTouch = [...touchWalls.slice(0, 5), { dir: 'U' as const, length: 340 }];
  const bad = resolvePreviewGeometry(badTouch);
  assert.equal(bad.error?.code, 'NOT_CLOSED');
  assert.deepEqual([bad.error?.residualDxCm, bad.error?.residualDyCm], [0, 10]);
  assert.ok(bad.error?.suspectWallSeqs?.includes(6));
  assert.equal(bad.areaM2, 0);
  assert.equal(buildPreviewDiagram(badTouch).closed, false);
});
