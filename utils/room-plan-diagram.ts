import type { DiagramRect, PointCm, ShortWallRef, WallLabel } from '@/services/room-plan.service';
import {
  DELTA,
  resolvePreviewGeometry,
  SHORT_WALL_MAX_CM,
  type GeometryDiagnostic,
  type GeometryWall,
  type PreviewWall,
} from './room-plan-geometry.ts';

export { DELTA, SHORT_WALL_MAX_CM };
export type { PreviewWall };

const LABEL_BASE_OFFSET_CM = 38;
const LABEL_STEP_CM = 34;
const LABEL_CHAR_WIDTH_CM = 18;
const LABEL_HEIGHT_CM = 30;

export interface PreviewDiagram {
  polygon: PointCm[];
  /** Full vertex chain including the final (possibly unclosed) point. */
  vertices: PointCm[];
  wallLabels: WallLabel[];
  shortWalls: ShortWallRef[];
  /** Exact per-wall start/end coordinates from the same geometry as labels and area. */
  wallSegments: Array<Pick<GeometryWall, 'seq' | 'dir' | 'lengthCm' | 'computed' | 'from' | 'to'>>;
  closed: boolean;
  diagnostic: GeometryDiagnostic | null;
  /** 0 unless the contour is closed and valid. */
  areaM2: number;
}

function signedArea(points: PointCm[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    twice += a.x * b.y - b.x * a.y;
  }
  return twice / 2;
}

function distanceToSegment(p: PointCm, a: PointCm, b: PointCm): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function boxesOverlap(a: DiagramRect, b: DiagramRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width &&
    a.y < b.y + b.height && b.y < a.y + a.height;
}

function minEdgeDistance(p: PointCm, polygon: PointCm[]): number {
  let min = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    min = Math.min(min, distanceToSegment(p, polygon[i], polygon[(i + 1) % polygon.length]));
  }
  return min;
}

/**
 * Mirrors the backend diagram rules for the pre-confirmation ("Shumi?") preview:
 * labels are placed outside the polygon; short walls (<= 50 cm) get numbers + list.
 * Geometry, labels, coordinates and area all come from resolvePreviewGeometry.
 */
export function buildPreviewDiagram(
  walls: PreviewWall[],
  _computedIds: number[] = [],
): PreviewDiagram {
  const geometry = resolvePreviewGeometry(walls);
  const polygon = geometry.polygon;
  if (geometry.walls.length < 3 || polygon.length < 3) {
    return {
      polygon,
      vertices: geometry.vertices,
      wallLabels: [],
      shortWalls: [],
      wallSegments: geometry.walls.map((w) => ({
        seq: w.seq,
        dir: w.dir,
        lengthCm: w.lengthCm,
        computed: w.computed,
        from: w.from,
        to: w.to,
      })),
      closed: geometry.closed,
      diagnostic: geometry.error,
      areaM2: geometry.areaM2,
    };
  }

  const orientation = signedArea(polygon) >= 0 ? 1 : -1;
  const placed: DiagramRect[] = [];
  const wallLabels: WallLabel[] = [];
  const shortWalls: ShortWallRef[] = [];
  let shortNumber = 0;

  for (let i = 0; i < geometry.walls.length; i++) {
    const w = geometry.walls[i];
    const a = w.from;
    const b = w.to;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey) || 1;
    const nx = (orientation * ey) / len;
    const ny = (-orientation * ex) / len;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

    const short = len <= SHORT_WALL_MAX_CM;
    if (short) {
      shortNumber += 1;
      shortWalls.push({
        number: shortNumber,
        wallSeq: w.seq,
        dir: w.dir,
        lengthCm: w.lengthCm,
        computed: w.computed,
      });
    }
    const text = short
      ? `#${shortNumber}`
      : `${w.lengthCm}${w.computed ? ' (hisoblangan)' : ''}`;
    const width = text.length * LABEL_CHAR_WIDTH_CM + 16;
    const height = LABEL_HEIGHT_CM;

    let x = mid.x;
    let y = mid.y;
    for (let step = 0; step < 16; step++) {
      const offset = LABEL_BASE_OFFSET_CM + step * LABEL_STEP_CM;
      x = mid.x + nx * offset;
      y = mid.y + ny * offset;
      const box: DiagramRect = { x: x - width / 2, y: y - height / 2, width, height };
      if (minEdgeDistance({ x, y }, polygon) > height / 2 + 12 &&
          !placed.some((p) => boxesOverlap(box, p))) {
        placed.push(box);
        break;
      }
    }
    wallLabels.push({
      wallSeq: w.seq,
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      text,
      computed: w.computed,
      short,
    });
  }

  return {
    polygon,
    vertices: geometry.vertices,
    wallLabels,
    shortWalls,
    wallSegments: geometry.walls.map((w) => ({
      seq: w.seq,
      dir: w.dir,
      lengthCm: w.lengthCm,
      computed: w.computed,
      from: w.from,
      to: w.to,
    })),
    closed: geometry.closed,
    diagnostic: geometry.error,
    areaM2: geometry.areaM2,
  };
}

/** ViewBox that includes room, carpet, open/cut regions and outside labels. */
export function buildDiagramViewBox(
  shapes: DiagramRect[],
  points: PointCm[],
  labels: Array<{ x: number; y: number; text: string }> = [],
  padCm = 70,
): string {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of points) {
    xs.push(p.x);
    ys.push(p.y);
  }
  for (const r of shapes) {
    xs.push(r.x, r.x + r.width);
    ys.push(r.y, r.y + r.height);
  }
  for (const l of labels) {
    const halfW = (l.text.length * LABEL_CHAR_WIDTH_CM + 16) / 2;
    xs.push(l.x - halfW, l.x + halfW);
    ys.push(l.y - LABEL_HEIGHT_CM / 2, l.y + LABEL_HEIGHT_CM / 2);
  }
  if (!xs.length) return `0 0 ${padCm * 4} ${padCm * 3}`;
  const minX = Math.min(...xs) - padCm;
  const maxX = Math.max(...xs) + padCm;
  const minY = Math.min(...ys) - padCm;
  const maxY = Math.max(...ys) + padCm;
  return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
}
