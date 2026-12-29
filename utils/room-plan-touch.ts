import type { RoomPlanDir } from '@/services/room-plan.service';

export interface PointPx {
  x: number;
  y: number;
}

export interface TouchWallPx {
  dir: RoomPlanDir;
  lengthPx: number;
  from: PointPx;
  to: PointPx;
}

/** Touch wall draft passed to the shared 2D canvas (px only, never cm). */
export interface TouchWallDraft {
  dir: RoomPlanDir;
  lengthPx: number;
}

export interface OrthogonalizeOptions {
  /** Ramer-Douglas-Peucker tolerance in CSS px. */
  simplifyPx?: number;
  /** Distance in px within which the stroke end is considered touching the start. */
  closeSnapPx?: number;
  /** Segments shorter than this in CSS px are finger jitter, never a wall. */
  minSegmentPx?: number;
  /** Perpendicular deviation in CSS px ignored when snapping to an axis. */
  jitterPx?: number;
}

export interface OrthogonalizedPath {
  raw: PointPx[];
  simplified: PointPx[];
  walls: TouchWallPx[];
  closed: boolean;
  /** True when the user ended near the starting point. */
  snappedToStart: boolean;
  /** Length of the auto-added closing connector in px (0 when user closed it). */
  autoClosedGapPx: number;
}

function dist(a: PointPx, b: PointPx): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function isHorizontal(dir: RoomPlanDir): boolean {
  return dir === 'R' || dir === 'L';
}

function opposite(a: RoomPlanDir, b: RoomPlanDir): boolean {
  return (a === 'R' && b === 'L') || (a === 'L' && b === 'R') ||
    (a === 'D' && b === 'U') || (a === 'U' && b === 'D');
}

function setWallLength(w: TouchWallPx): void {
  w.lengthPx = isHorizontal(w.dir)
    ? Math.abs(w.to.x - w.from.x)
    : Math.abs(w.to.y - w.from.y);
}

/** Removes duplicate / sub-pixel jitter samples. */
export function deduplicatePoints(points: PointPx[], minDistPx = 2): PointPx[] {
  const out: PointPx[] = [];
  for (const p of points) {
    if (!out.length || dist(out[out.length - 1], p) >= minDistPx) out.push(p);
  }
  return out;
}

/** Moving-average smoothing that keeps the first and last points intact. */
export function smoothPoints(points: PointPx[], passes = 2): PointPx[] {
  let current = points;
  for (let pass = 0; pass < passes; pass++) {
    if (current.length < 3) break;
    current = current.map((p, i) => {
      if (i === 0 || i === current.length - 1) return p;
      const a = current[i - 1];
      const b = current[i + 1];
      return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
    });
  }
  return current;
}

/** Ramer-Douglas-Peucker polyline simplification. */
export function simplifyPoints(points: PointPx[], tolerancePx: number): PointPx[] {
  if (points.length <= 2) return points.slice();
  const first = points[0];
  const last = points[points.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const len2 = dx * dx + dy * dy;

  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    let d: number;
    if (len2 === 0) {
      d = dist(first, p);
    } else {
      const t = Math.max(0, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / len2));
      d = dist(p, { x: first.x + t * dx, y: first.y + t * dy });
    }
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist <= tolerancePx) return [first, last];
  const left = simplifyPoints(points.slice(0, index + 1), tolerancePx);
  const right = simplifyPoints(points.slice(index), tolerancePx);
  return [...left.slice(0, -1), ...right];
}

function pushWall(walls: TouchWallPx[], dir: RoomPlanDir, from: PointPx, to: PointPx): void {
  const lengthPx = isHorizontal(dir) ? Math.abs(to.x - from.x) : Math.abs(to.y - from.y);
  if (lengthPx < 0.5) return;
  walls.push({ dir, lengthPx, from: { ...from }, to: { ...to } });
}

function axisStep(from: PointPx, to: PointPx, preferX: boolean): { dir: RoomPlanDir; end: PointPx } {
  if (preferX) {
    const dir: RoomPlanDir = to.x >= from.x ? 'R' : 'L';
    return { dir, end: { x: to.x, y: from.y } };
  }
  const dir: RoomPlanDir = to.y >= from.y ? 'D' : 'U';
  return { dir, end: { x: from.x, y: to.y } };
}

/** Merges consecutive walls pointing the same way. */
function mergeSameDir(walls: TouchWallPx[]): boolean {
  let merged = false;
  for (let i = 0; i < walls.length - 1; i++) {
    const a = walls[i];
    const b = walls[i + 1];
    if (a.dir === b.dir) {
      a.to = { ...b.to };
      setWallLength(a);
      walls.splice(i + 1, 1);
      merged = true;
      i--;
    }
  }
  return merged;
}

/** Cancels collinear back-and-forth tremor spikes (e.g. U156 then D33 -> U123). */
function cancelOppositePairs(walls: TouchWallPx[]): boolean {
  let cancelled = false;
  for (let i = 0; i < walls.length - 1; i++) {
    const a = walls[i];
    const b = walls[i + 1];
    if (!opposite(a.dir, b.dir)) continue;
    // Collinear check: both walls must lie on the same axis line.
    if (isHorizontal(a.dir)
      ? Math.abs(a.from.y - b.from.y) > 1
      : Math.abs(a.from.x - b.from.x) > 1) continue;

    if (a.lengthPx >= b.lengthPx) {
      a.lengthPx -= b.lengthPx;
      a.to = { ...b.to };
      walls.splice(i + 1, 1);
    } else {
      b.lengthPx -= a.lengthPx;
      b.from = { ...a.to };
      walls.splice(i, 1);
    }
    if (walls[i] && walls[i].lengthPx < 0.5) walls.splice(i, 1);
    cancelled = true;
    i = Math.max(-1, i - 2);
  }
  return cancelled;
}

function cleanupWalls(walls: TouchWallPx[], minSegmentPx: number): void {
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 20) {
    changed = mergeSameDir(walls) || cancelOppositePairs(walls);
    // Drop trailing micro tremor segments only; genuine short walls inside the
    // contour (e.g. a 50 cm step) are untouched.
    while (walls.length > 4 && walls[walls.length - 1].lengthPx < minSegmentPx) {
      walls.pop();
      changed = true;
    }
  }
}

/**
 * Turns a jittery finger stroke (CSS px) into an ordered, closed, axis-aligned
 * wall sequence. Tremor filtering uses ONLY screen-pixel distances, never cm.
 * Lengths stay in px — callers must never scale them to cm without explicit
 * user input/confirmation.
 */
export function orthogonalizePath(
  raw: PointPx[],
  options: OrthogonalizeOptions = {},
): OrthogonalizedPath {
  const xs = raw.map((p) => p.x);
  const ys = raw.map((p) => p.y);
  const spanX = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
  const spanY = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  const bboxMin = Math.max(40, Math.min(spanX, spanY));
  const coarse: Required<OrthogonalizeOptions> = {
    simplifyPx: options?.simplifyPx ?? Math.max(1, bboxMin * 0.02),
    closeSnapPx: options?.closeSnapPx ?? Math.max(22, bboxMin * 0.14),
    minSegmentPx: options?.minSegmentPx ?? Math.max(4, bboxMin * 0.025),
    jitterPx: options?.jitterPx ?? Math.max(3, bboxMin * 0.03),
  };
  const smoothed = smoothPoints(deduplicatePoints(raw, 2), 2);
  const chosen = resolveCandidate(raw, simplifyPoints(smoothed, coarse.simplifyPx), coarse);

  // If coarse simplification flattened a single genuine short step (e.g. 50 cm
  // ~ 10 px in a 1500x1000 sm room), retry with a fine RDP pass and keep it
  // only when it shows exactly one short wall plus >= 3 long walls.
  const shortCut = bboxMin * 0.06;
  const shortCount = (ws: TouchWallPx[]) => ws.filter((w) => w.lengthPx < shortCut).length;
  if (chosen.closed && shortCount(chosen.walls) === 0) {
    const fine: Required<OrthogonalizeOptions> = {
      ...coarse,
      simplifyPx: options?.simplifyPx ?? Math.max(0.8, bboxMin * 0.005),
      minSegmentPx: options?.minSegmentPx ?? 4,
      jitterPx: options?.jitterPx ?? Math.max(3, bboxMin * 0.02),
    };
    const refined = resolveCandidate(raw, simplifyPoints(smoothed, fine.simplifyPx), fine);
    if (refined.closed && shortCount(refined.walls) === 1 &&
        refined.walls.filter((w) => w.lengthPx >= shortCut).length >= 3) {
      return refined;
    }
  }
  return chosen;
}

function resolveCandidate(
  raw: PointPx[],
  cleaned: PointPx[],
  opt: Required<OrthogonalizeOptions>,
): OrthogonalizedPath {
  const walls: TouchWallPx[] = [];

  let cursor = cleaned[0] ?? { x: 0, y: 0 };
  for (let i = 1; i < cleaned.length; i++) {
    const target = cleaned[i];
    const dx = target.x - cursor.x;
    const dy = target.y - cursor.y;
    if (Math.hypot(dx, dy) < opt.minSegmentPx) continue;
    // Snap jitter below jitterPx perpendicular to the stroke onto the axis.
    let preferX: boolean;
    if (Math.abs(dy) <= opt.jitterPx) preferX = true;
    else if (Math.abs(dx) <= opt.jitterPx) preferX = false;
    else preferX = Math.abs(dx) >= Math.abs(dy);
    const step = axisStep(cursor, target, preferX);
    pushWall(walls, step.dir, cursor, step.end);
    cursor = step.end;
  }

  cleanupWalls(walls, opt.minSegmentPx);

  const start = walls[0]?.from ?? cleaned[0] ?? { x: 0, y: 0 };
  let end = walls.length ? walls[walls.length - 1].to : start;
  const userClosed = Boolean(walls.length) && dist(end, start) <= opt.closeSnapPx + 2;

  if (userClosed) {
    // Remove a leading tremor hook: a short first wall whose start lies right
    // next to where the finger finished (purely screen-pixel proximity).
    const closingPoint = walls[walls.length - 1]?.to ?? start;
    const hookPx = opt.closeSnapPx + 8;
    while (walls.length >= 4 &&
           walls[0].lengthPx <= hookPx &&
           dist(walls[0].from, closingPoint) <= hookPx &&
           walls[0].dir !== walls[1].dir &&
           !opposite(walls[0].dir, walls[1].dir)) {
      walls.shift();
    }
    let s = walls[0]?.from ?? start;
    const last = walls[walls.length - 1];
    if (!last) return {
      raw, simplified: cleaned, walls, closed: false, snappedToStart: true, autoClosedGapPx: 0,
    };
    end = last.to;

    // Project the last wall's end onto the start's coordinate along its own axis.
    if (isHorizontal(last.dir) && Math.abs(s.y - end.y) <= opt.closeSnapPx) {
      const sameSign = last.dir === 'R' ? s.x >= last.from.x : s.x <= last.from.x;
      if (sameSign) {
        last.to = { x: s.x, y: end.y };
        setWallLength(last);
        end = last.to;
      }
    } else if (!isHorizontal(last.dir) && Math.abs(s.x - end.x) <= opt.closeSnapPx) {
      const sameSign = last.dir === 'D' ? s.y >= last.from.y : s.y <= last.from.y;
      if (sameSign) {
        last.to = { x: end.x, y: s.y };
        setWallLength(last);
        end = last.to;
      }
    }

    // Absorb the remaining <= closeSnapPx gap into the first wall's start
    // instead of creating a 2-3 px connector wall.
    const first = walls[0];
    if (first) {
      if (isHorizontal(first.dir) && Math.abs(s.x - end.x) <= opt.closeSnapPx) {
        const sameSign = first.dir === 'R' ? first.to.x >= end.x : first.to.x <= end.x;
        if (sameSign) {
          first.from = { x: end.x, y: first.from.y };
          setWallLength(first);
          s = first.from;
        }
      } else if (!isHorizontal(first.dir) && Math.abs(s.y - end.y) <= opt.closeSnapPx) {
        const sameSign = first.dir === 'D' ? first.to.y >= end.y : first.to.y <= end.y;
        if (sameSign) {
          first.from = { x: first.from.x, y: end.y };
          setWallLength(first);
          s = first.from;
        }
      }
    }
    cleanupWalls(walls, opt.minSegmentPx);
  }

  // Genuinely open stroke: add at most 2 orthogonal connectors to close it.
  const closedStart = walls[0]?.from ?? start;
  let closedEnd = walls.length ? walls[walls.length - 1].to : closedStart;
  const autoClosedGapPx = userClosed ? 0 : Math.round(dist(closedEnd, closedStart));
  if (walls.length >= 2 && dist(closedEnd, closedStart) > 0.5) {
    const first = axisStep(closedEnd, closedStart,
      Math.abs(closedStart.x - closedEnd.x) >= Math.abs(closedStart.y - closedEnd.y));
    pushWall(walls, first.dir, closedEnd, first.end);
    const second = axisStep(first.end, closedStart,
      Math.abs(closedStart.x - first.end.x) >= Math.abs(closedStart.y - first.end.y));
    pushWall(walls, second.dir, first.end, second.end);
    cleanupWalls(walls, opt.minSegmentPx);
  }

  const finalStart = walls[0]?.from ?? start;
  const finalEnd = walls.length ? walls[walls.length - 1].to : finalStart;
  return {
    raw,
    simplified: cleaned,
    walls,
    closed: walls.length >= 3 && dist(finalEnd, finalStart) <= 0.5,
    snappedToStart: userClosed,
    autoClosedGapPx,
  };
}
