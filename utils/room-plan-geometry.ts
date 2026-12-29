import type { PointCm, RoomPlanDir } from '@/services/room-plan.service';

export const DELTA: Record<RoomPlanDir, { x: number; y: number }> = {
  R: { x: 1, y: 0 },
  L: { x: -1, y: 0 },
  D: { x: 0, y: 1 },
  U: { x: 0, y: -1 },
};

export const CLOSURE_TOLERANCE_CM = 1;
export const SHORT_WALL_MAX_CM = 50;

export const DIR_LABEL: Record<RoomPlanDir, string> = {
  R: "O'ng",
  L: 'Chap',
  D: 'Past',
  U: 'Tepa',
};

/** Shared 2D canvas label: never shows pixels, shows "? sm" until entered. */
export function formatWallLengthLabel(lengthCm: number | null | undefined): string {
  return typeof lengthCm === 'number' && Number.isInteger(lengthCm) && lengthCm > 0
    ? `${lengthCm} sm`
    : '? sm';
}

export interface PreviewWall {
  dir: RoomPlanDir;
  length: number | null;
  computed?: boolean;
}

export type GeometryErrorCode =
  | 'EMPTY_PLAN'
  | 'INVALID_DIR'
  | 'INVALID_LENGTH'
  | 'MISSING_DIMENSIONS'
  | 'NOT_CLOSED'
  | 'SELF_INTERSECTING'
  | 'DEGENERATE_AREA';

export interface GeometryDiagnostic {
  code: GeometryErrorCode;
  message: string;
  wallSeq?: number;
  suspectWallSeqs?: number[];
  residualDxCm?: number;
  residualDyCm?: number;
  gapFrom?: PointCm;
}

export interface GeometryWall {
  seq: number;
  dir: RoomPlanDir;
  lengthCm: number;
  computed: boolean;
  dx: number;
  dy: number;
  from: PointCm;
  to: PointCm;
}

export interface PreviewGeometry {
  walls: GeometryWall[];
  /** Wall start points plus the final closing point. */
  vertices: PointCm[];
  /** Distinct contour vertices (without duplicated closing point). */
  polygon: PointCm[];
  areaCm2: number;
  /** Always 0 unless the contour is closed and valid. */
  areaM2: number;
  computedSeqs: number[];
  closed: boolean;
  error: GeometryDiagnostic | null;
}

function axisOf(dir: RoomPlanDir): 'x' | 'y' {
  return DELTA[dir].x !== 0 ? 'x' : 'y';
}

function segmentsCross(
  a: PointCm,
  b: PointCm,
  c: PointCm,
  d: PointCm,
): boolean {
  const cross = (p: PointCm, q: PointCm, r: PointCm) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);

  const o1 = cross(a, b, c);
  const o2 = cross(a, b, d);
  const o3 = cross(c, d, a);
  const o4 = cross(c, d, b);

  const onSegment = (p: PointCm, q: PointCm, r: PointCm) =>
    Math.min(p.x, q.x) <= r.x &&
    r.x <= Math.max(p.x, q.x) &&
    Math.min(p.y, q.y) <= r.y &&
    r.y <= Math.max(p.y, q.y);

  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
      ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return true;
  }
  if (o1 === 0 && onSegment(a, b, c) && (c.x !== a.x || c.y !== a.y) && (c.x !== b.x || c.y !== b.y)) return true;
  if (o2 === 0 && onSegment(a, b, d) && (d.x !== a.x || d.y !== a.y) && (d.x !== b.x || d.y !== b.y)) return true;
  if (o3 === 0 && onSegment(c, d, a) && (a.x !== c.x || a.y !== c.y) && (a.x !== d.x || a.y !== d.y)) return true;
  if (o4 === 0 && onSegment(c, d, b) && (b.x !== c.x || b.y !== c.y) && (b.x !== d.x || b.y !== d.y)) return true;
  return false;
}

function validateNoSelfIntersection(points: PointCm[]): boolean {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(a, b, points[j], points[(j + 1) % n])) return false;
    }
  }
  return true;
}

function polygonAreaCm2(points: PointCm[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    twice += p.x * q.y - q.x * p.y;
  }
  return Math.abs(twice) / 2;
}

function emptyGeometry(
  walls: GeometryWall[],
  vertices: PointCm[],
  error: GeometryDiagnostic,
): PreviewGeometry {
  return {
    walls,
    vertices,
    polygon: vertices.slice(0, -1),
    areaCm2: 0,
    areaM2: 0,
    computedSeqs: walls.filter((w) => w.computed).map((w) => w.seq),
    closed: false,
    error,
  };
}

export interface AutoResolution<T extends PreviewWall> {
  /** Walls with single-unknown-per-axis values filled in and computed flags set. */
  walls: Array<T & { computed: boolean }>;
  computedSeqs: number[];
  error: GeometryDiagnostic | null;
}

/**
 * Balances each axis using exact sums: R total = L total, D total = U total.
 * Only a SINGLE unknown wall per axis is auto-resolved (marked "computed").
 * Two or more unknowns on the same axis are NEVER guessed — the user is asked.
 */
export function resolveAutoDimensions<T extends PreviewWall>(walls: T[]): AutoResolution<T> {
  const missingByAxis: Record<'x' | 'y', number[]> = { x: [], y: [] };
  const knownSumByAxis: Record<'x' | 'y', number> = { x: 0, y: 0 };
  walls.forEach((w, i) => {
    const axis = axisOf(w.dir);
    if (w.length === null || w.length === undefined) missingByAxis[axis].push(i);
    else knownSumByAxis[axis] += DELTA[w.dir][axis] * w.length;
  });

  const out = walls.map((w) => ({ ...w, computed: false })) as Array<T & { computed: boolean }>;
  const computedSeqs: number[] = [];

  for (const axis of ['x', 'y'] as const) {
    const missing = missingByAxis[axis];
    if (missing.length >= 2) {
      const seqs = missing.map((i) => i + 1);
      return {
        walls: out,
        computedSeqs,
        error: {
          code: 'MISSING_DIMENSIONS',
          message: `${axis === 'x' ? 'Gorizontal' : 'Vertikal'} o‘qda ${seqs.length} ta devor noma’lum (${seqs.join(', ')}) — taxmin qilmayman, ularni kiriting.`,
          suspectWallSeqs: seqs,
        },
      };
    }
    if (missing.length === 1) {
      const i = missing[0];
      const seq = i + 1;
      const length = -knownSumByAxis[axis] * DELTA[out[i].dir][axis];
      if (!Number.isInteger(length) || length <= 0) {
        return {
          walls: out,
          computedSeqs,
          error: {
            code: 'INVALID_LENGTH',
            message: `Devor ${seq} avtomatik hisoblanganda nol yoki manfiy chiqdi (${length} sm). Qo‘shni devorlarning yo‘nalishi yoki uzunligini tekshiring.`,
            wallSeq: seq,
            suspectWallSeqs: [seq],
          },
        };
      }
      out[i].length = length;
      out[i].computed = true;
      computedSeqs.push(seq);
    }
  }
  return { walls: out, computedSeqs, error: null };
}

/**
 * Resolves wall directions and lengths into exact cm coordinates.
 * This is the single source of truth for the preview diagram, wall labels,
 * coordinate diagnostics and area — the same rules as backend buildRoomPlan.
 */
export function resolvePreviewGeometry(
  walls: PreviewWall[],
  options: { strict?: boolean } = {},
): PreviewGeometry {
  if (!Array.isArray(walls) || walls.length < 3) {
    return emptyGeometry([], [], {
      code: 'EMPTY_PLAN',
      message: 'Kamida 3 ta devor kerak.',
    });
  }

  for (let i = 0; i < walls.length; i++) {
    const seq = i + 1;
    const w = walls[i];
    if (!w || !(w.dir in DELTA)) {
      return emptyGeometry([], [], {
        code: 'INVALID_DIR',
        message: `Devor ${seq}: yo‘nalish faqat R, L, D, U bo‘lishi kerak (berilgani: ${String(w?.dir)}).`,
        wallSeq: seq,
        suspectWallSeqs: [seq],
      });
    }
    if (w.length !== null && w.length !== undefined &&
        (!Number.isInteger(w.length) || w.length <= 0)) {
      return emptyGeometry([], [], {
        code: 'INVALID_LENGTH',
        message: `Devor ${seq}: uzunlik butun va musbat santimetr bo‘lishi kerak (berilgani: ${w.length}).`,
        wallSeq: seq,
        suspectWallSeqs: [seq],
      });
    }
  }

  let inputWalls: PreviewWall[] = walls;
  if (options.strict) {
    const missingSeqs = walls
      .map((w, i) => (w.length === null || w.length === undefined ? i + 1 : -1))
      .filter((s) => s > 0);
    if (missingSeqs.length > 0) {
      return emptyGeometry([], [], {
        code: 'MISSING_DIMENSIONS',
        message: `O‘lchamlari kiritilmagan devorlar: ${missingSeqs.join(', ')}. Ularni kiriting; taxmin qilinmaydi.`,
        suspectWallSeqs: missingSeqs,
      });
    }
  } else {
    const auto = resolveAutoDimensions(walls);
    if (auto.error) return emptyGeometry([], [], auto.error);
    inputWalls = auto.walls;
  }

  const resolved: GeometryWall[] = inputWalls.map((w, i) => {
    const lengthCm = w.length!;
    const dx = DELTA[w.dir].x * lengthCm;
    const dy = DELTA[w.dir].y * lengthCm;
    return {
      seq: i + 1,
      dir: w.dir,
      lengthCm,
      computed: Boolean((w as PreviewWall & { computed?: boolean }).computed),
      dx, dy, from: { x: 0, y: 0 }, to: { x: 0, y: 0 },
    };
  });

  for (const w of resolved) {
    if (!Number.isInteger(w.lengthCm) || w.lengthCm <= 0) {
      return emptyGeometry([], [], {
        code: 'INVALID_LENGTH',
        message: `Devor ${w.seq}: hisoblangan uzunlik butun va musbat sm emas (${w.lengthCm}). Qo‘shni devorlarning yo‘nalishi yoki uzunligini tekshiring.`,
        wallSeq: w.seq,
        suspectWallSeqs: [w.seq],
      });
    }
  }

  const vertices: PointCm[] = [{ x: 0, y: 0 }];
  for (const w of resolved) {
    const prev = vertices[vertices.length - 1];
    w.from = { ...prev };
    w.to = { x: prev.x + w.dx, y: prev.y + w.dy };
    vertices.push({ ...w.to });
  }

  const residualDx = vertices[vertices.length - 1].x;
  const residualDy = vertices[vertices.length - 1].y;
  if (Math.abs(residualDx) > CLOSURE_TOLERANCE_CM ||
      Math.abs(residualDy) > CLOSURE_TOLERANCE_CM) {
    const affectedAxes = (['x', 'y'] as const).filter((axis) =>
      Math.abs(axis === 'x' ? residualDx : residualDy) > CLOSURE_TOLERANCE_CM,
    );
    const suspectWallSeqs = Array.from(new Set(
      affectedAxes.flatMap((axis) =>
        resolved.filter((w) => axisOf(w.dir) === axis).map((w) => w.seq),
      ),
    )).sort((a, b) => a - b);
    const lastAffected = [...resolved].reverse().find((w) =>
      affectedAxes.includes(axisOf(w.dir)),
    );
    const primarySeq = lastAffected?.seq ?? suspectWallSeqs[suspectWallSeqs.length - 1] ?? resolved.length;
    const primary = resolved[primarySeq - 1];
    const last = vertices[vertices.length - 1];
    const fixX = -residualDx;
    const fixY = -residualDy;

    const sumR = resolved.filter((w) => w.dir === 'R').reduce((s, w) => s + w.lengthCm, 0);
    const sumL = resolved.filter((w) => w.dir === 'L').reduce((s, w) => s + w.lengthCm, 0);
    const sumD = resolved.filter((w) => w.dir === 'D').reduce((s, w) => s + w.lengthCm, 0);
    const sumU = resolved.filter((w) => w.dir === 'U').reduce((s, w) => s + w.lengthCm, 0);
    const message = options.strict
      ? `Kontur yopilmayapti: o‘ng ${sumR} sm vs chap ${sumL} sm (farq ${residualDx} sm); ` +
        `past ${sumD} sm vs tepa ${sumU} sm (farq ${residualDy} sm). ` +
        `O‘lchamni o‘zing to‘g‘rilamayman — devorlar: ${suspectWallSeqs.join(', ')}; qaysi birini o‘zgartirish kerak?`
      : `Devor ${primarySeq} (${DIR_LABEL[primary.dir]}, ${primary.lengthCm} sm): reja yopilmayapti ` +
        `(siljish: ${residualDx} sm, ${residualDy} sm). ` +
        `Oxirgi nuqta (${last.x}, ${last.y}); (0, 0) ga yopish uchun x bo‘yicha ${fixX} sm, y bo‘yicha ${fixY} sm tuzatish kerak. ` +
        `Tekshiriladigan devorlar: ${suspectWallSeqs.join(', ')}.`;

    return emptyGeometry(resolved, vertices, {
      code: 'NOT_CLOSED',
      message,
      wallSeq: primarySeq,
      suspectWallSeqs,
      residualDxCm: residualDx,
      residualDyCm: residualDy,
      gapFrom: last,
    });
  }

  vertices[vertices.length - 1] = { ...vertices[0] };
  const polygon = vertices.slice(0, -1);

  if (!validateNoSelfIntersection(polygon)) {
    return emptyGeometry(resolved, vertices, {
      code: 'SELF_INTERSECTING',
      message: 'Devorlar bir-birini kesib o‘tadi; xona yuzasi hisoblanmadi.',
      suspectWallSeqs: resolved.map((w) => w.seq),
    });
  }

  const areaCm2 = polygonAreaCm2(polygon);
  if (areaCm2 <= 0) {
    return emptyGeometry(resolved, vertices, {
      code: 'DEGENERATE_AREA',
      message: 'Xona yuzasi nolga teng; konturni tekshiring.',
      suspectWallSeqs: resolved.map((w) => w.seq),
    });
  }

  return {
    walls: resolved,
    vertices,
    polygon,
    areaCm2,
    areaM2: Number((areaCm2 / 10000).toFixed(4)),
    computedSeqs: resolved.filter((w) => w.computed).map((w) => w.seq),
    closed: true,
    error: null,
  };
}
