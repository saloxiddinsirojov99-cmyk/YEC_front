import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDiagramViewBox, buildPreviewDiagram } from './room-plan-diagram.ts';

function pointInPolygon(p: { x: number; y: number }, polygon: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const intersect =
      (a.y > p.y) !== (b.y > p.y) &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distanceToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

const exampleWalls = [
  { dir: 'R' as const, length: 600 },
  { dir: 'D' as const, length: 50 },
  { dir: 'R' as const, length: 300 },
  { dir: 'D' as const, length: 28 },
  { dir: 'R' as const, length: 100 },
  { dir: 'D' as const, length: 300 },
  { dir: 'L' as const, length: 1000 },
  { dir: 'U' as const, length: null },
];

test('preview diagram puts labels outside the room, clear of lines and each other', () => {
  const diagram = buildPreviewDiagram(exampleWalls, [8]);
  assert.equal(diagram.wallLabels.length, 8);
  assert.deepEqual(diagram.shortWalls.map((s) => s.lengthCm), [50, 28]);
  assert.deepEqual(diagram.wallLabels.filter((l) => l.short).map((l) => l.text), ['#1', '#2']);
  assert.ok(diagram.wallLabels.some((l) => l.text.includes('hisoblangan')));

  for (const label of diagram.wallLabels) {
    assert.equal(pointInPolygon({ x: label.x, y: label.y }, diagram.polygon), false);
    for (let i = 0; i < diagram.polygon.length; i++) {
      const d = distanceToSegment(
        { x: label.x, y: label.y },
        diagram.polygon[i],
        diagram.polygon[(i + 1) % diagram.polygon.length],
      );
      assert.ok(d > 20, `label ${label.text} too close to wall: ${d}`);
    }
  }

  const boxes = diagram.wallLabels.map((l) => {
    const w = l.text.length * 18 + 16;
    return { x: l.x - w / 2, y: l.y - 15, width: w, height: 30 };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = a.x < b.x + b.width && b.x < a.x + a.width &&
        a.y < b.y + b.height && b.y < a.y + a.height;
      assert.equal(overlap, false, `labels ${i} and ${j} overlap`);
    }
  }
});

test('viewBox covers all shapes and outside labels', () => {
  const diagram = buildPreviewDiagram(exampleWalls);
  const vb = buildDiagramViewBox(
    [{ x: 0, y: 0, width: 1002, height: 350 }],
    diagram.polygon,
    diagram.wallLabels,
  );
  const [minX, minY, w, h] = vb.split(' ').map(Number);
  for (const l of diagram.wallLabels) {
    assert.ok(l.x > minX && l.x < minX + w);
    assert.ok(l.y > minY && l.y < minY + h);
  }
});
