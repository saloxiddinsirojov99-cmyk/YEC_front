import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolvePreviewGeometry, type PreviewWall } from './room-plan-geometry.ts';

// Built from scratch/backend_repo/src/room-plan/room-plan.geometry.ts via `npm run build`.
const require = createRequire(import.meta.url);
const { buildRoomPlan } = require('../../backend_repo/dist/room-plan/room-plan.geometry.js');

const CODE_MAP: Record<string, string> = {
  INVALID_LENGTH: 'INVALID_WALL',
};

interface Case {
  name: string;
  walls: PreviewWall[];
}

const cases: Case[] = [
  {
    name: '700 x 350 rectangle',
    walls: [
      { dir: 'R', length: 700 },
      { dir: 'D', length: 350 },
      { dir: 'L', length: 700 },
      { dir: 'U', length: 350 },
    ],
  },
  {
    name: '600 x 300 room',
    walls: [
      { dir: 'R', length: 600 },
      { dir: 'D', length: 300 },
      { dir: 'L', length: 600 },
      { dir: 'U', length: 300 },
    ],
  },
  {
    name: 'complex room with 50 cm short walls and computed last wall',
    walls: [
      { dir: 'R', length: 600 },
      { dir: 'D', length: 50 },
      { dir: 'R', length: 300 },
      { dir: 'D', length: 28 },
      { dir: 'R', length: 100 },
      { dir: 'D', length: 300 },
      { dir: 'L', length: 1000 },
      { dir: 'U', length: null },
    ],
  },
  {
    name: 'computed last wall (400 x 300)',
    walls: [
      { dir: 'R', length: 400 },
      { dir: 'D', length: 300 },
      { dir: 'L', length: 400 },
      { dir: 'U', length: null },
    ],
  },
  {
    name: 'two computed walls (400 x 300)',
    walls: [
      { dir: 'R', length: 400 },
      { dir: 'D', length: 300 },
      { dir: 'L', length: null },
      { dir: 'U', length: null },
    ],
  },
  {
    name: 'touch-drawn stepped contour with 50 cm short wall',
    walls: [
      { dir: 'R', length: 600 },
      { dir: 'D', length: 50 },
      { dir: 'R', length: 100 },
      { dir: 'D', length: 300 },
      { dir: 'L', length: 700 },
      { dir: 'U', length: 350 },
    ],
  },
  {
    name: 'unclosed contour (-50, 300)',
    walls: [
      { dir: 'R', length: 50 },
      { dir: 'D', length: 50 },
      { dir: 'D', length: 50 },
      { dir: 'D', length: 50 },
      { dir: 'D', length: 50 },
      { dir: 'D', length: 50 },
      { dir: 'D', length: 50 },
      { dir: 'L', length: 100 },
    ],
  },
  {
    name: 'self-intersecting contour',
    walls: [
      { dir: 'R', length: 400 },
      { dir: 'D', length: 400 },
      { dir: 'L', length: 600 },
      { dir: 'U', length: 600 },
      { dir: 'R', length: 600 },
      { dir: 'L', length: 400 },
      { dir: 'D', length: 200 },
    ],
  },
];

for (const c of cases) {
  test(`frontend/backend parity: ${c.name}`, () => {
    const front = resolvePreviewGeometry(c.walls);
    let back: any;
    let backError: any = null;
    try {
      back = buildRoomPlan(c.walls);
    } catch (err: any) {
      backError = err;
    }

    if (front.error) {
      assert.ok(backError, 'backend should also reject this input');
      assert.equal(
        front.error.code,
        CODE_MAP[backError.code] ?? backError.code,
        'error code parity',
      );
      assert.equal(front.areaM2, 0);
      if (front.error.code === 'NOT_CLOSED') {
        assert.equal(front.error.residualDxCm, backError.details?.residualDxCm);
        assert.equal(front.error.residualDyCm, backError.details?.residualDyCm);
      }
      return;
    }

    assert.equal(backError, null, `backend unexpectedly rejected: ${backError?.message}`);
    assert.equal(front.walls.length, back.walls.length);
    for (let i = 0; i < front.walls.length; i++) {
      assert.deepEqual(
        {
          seq: front.walls[i].seq,
          dir: front.walls[i].dir,
          lengthCm: front.walls[i].lengthCm,
          dx: front.walls[i].dx,
          dy: front.walls[i].dy,
          computed: front.walls[i].computed,
          from: front.walls[i].from,
          to: front.walls[i].to,
        },
        {
          seq: back.walls[i].seq,
          dir: back.walls[i].dir,
          lengthCm: back.walls[i].lengthCm,
          dx: back.walls[i].dx,
          dy: back.walls[i].dy,
          computed: back.walls[i].computed,
          from: back.vertices[i],
          to: back.vertices[i + 1],
        },
        `wall ${i + 1} parity`,
      );
    }
    assert.deepEqual(front.vertices, back.vertices);
    assert.equal(front.areaCm2, back.areaCm2);
    assert.equal(front.areaM2, back.areaM2);
  });
}
