'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoomPlanDir } from '@/services/room-plan.service';
import { formatWallLengthLabel, resolvePreviewGeometry, type GeometryWall } from '@/utils/room-plan-geometry.ts';
import { orthogonalizePath, type PointPx, type TouchWallDraft } from '@/utils/room-plan-touch.ts';

export interface CanvasWall {
  id: number;
  dir: RoomPlanDir;
  lengthCm: number | null;
  /** Pixel length from a finger/AI trace, used only while cm values are missing. */
  lengthPx?: number;
  source: 'manual' | 'vision' | 'touch';
  confidence?: number;
  /** Derived: automatically balanced from R=L / D=U sums. */
  auto?: boolean;
}

interface Props {
  walls: CanvasWall[];
  activeSeq: number | null;
  suspectSeqs?: number[];
  mode: 'draw' | 'edit';
  onStrokeComplete: (walls: TouchWallDraft[]) => void;
  onSelectWall: (seq: number) => void;
  /** Corner drag: user must enter new cm values; nothing is auto-calculated. */
  onCornerDrag: (seqs: number[]) => void;
}

const DIR_ARROW: Record<RoomPlanDir, string> = { R: '→', L: '←', D: '↓', U: '↑' };
const PAD = 60;
const EMPTY_POINTS: PointPx[] = [];

function labelPositions(walls: GeometryWall[]): Array<{ seq: number; x: number; y: number }> {
  if (walls.length < 3) return [];
  const pts = walls.map((w) => w.from);
  let twice = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    twice += a.x * b.y - b.x * a.y;
  }
  const orientation = twice >= 0 ? 1 : -1;
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  return walls.map((w) => {
    const dx = w.to.x - w.from.x;
    const dy = w.to.y - w.from.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (orientation * dy) / len;
    const ny = (-orientation * dx) / len;
    const mid = { x: (w.from.x + w.to.x) / 2, y: (w.from.y + w.to.y) / 2 };
    const boxW = Math.max(48, '? sm avto'.length * 9);
    const boxH = 22;
    let x = mid.x;
    let y = mid.y;
    for (let step = 0; step < 14; step++) {
      const off = 26 + step * 22;
      x = mid.x + nx * off;
      y = mid.y + ny * off;
      const box = { x: x - boxW / 2, y: y - boxH / 2, w: boxW, h: boxH };
      const overlap = placed.some((p) =>
        box.x < p.x + p.w && p.x < box.x + box.w && box.y < p.y + p.h && p.y < box.y + box.h);
      if (!overlap) { placed.push(box); break; }
    }
    return { seq: w.seq, x, y };
  });
}

export default function RoomPlanCanvas({
  walls,
  activeSeq,
  suspectSeqs = [],
  mode,
  onStrokeComplete,
  onSelectWall,
  onCornerDrag,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const drawingRef = useRef(false);
  const rawRef = useRef<PointPx[]>([]);
  const originRef = useRef<{ left: number; top: number } | null>(null);
  const pinchRef = useRef<{ dist: number; scale: number; tx: number; ty: number; cx: number; cy: number } | null>(null);
  const dragRef = useRef<{ corner: number; start: PointPx; last: PointPx } | null>(null);

  const [size, setSize] = useState({ w: 340, h: 280 });
  const [raw, setRaw] = useState<PointPx[]>([]);
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const [ghost, setGhost] = useState<{ from: PointPx; to: PointPx } | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Non-passive native touch/wheel listeners: stop browser panning/zooming.
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const block = (e: Event) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', block, { passive: false });
    el.addEventListener('touchmove', block, { passive: false });
    el.addEventListener('wheel', block, { passive: false });
    return () => {
      el.removeEventListener('touchstart', block);
      el.removeEventListener('touchmove', block);
      el.removeEventListener('wheel', block);
    };
  }, []);

  const allCm = walls.length >= 3 && walls.every((w) => typeof w.lengthCm === 'number' && w.lengthCm > 0);
  const geometry = useMemo(() => {
    if (!walls.length) return null;
    // Real cm proportions as soon as all dimensions are entered; otherwise
    // display the traced px shape with "? sm" labels (never px numbers).
    return resolvePreviewGeometry(
      walls.map((w) => ({ dir: w.dir, length: allCm ? w.lengthCm : Math.round(w.lengthPx ?? 60) })),
    );
  }, [walls, allCm]);

  const vertices = geometry?.vertices ?? EMPTY_POINTS;
  const labels = useMemo(() => labelPositions(geometry?.walls ?? []), [geometry]);
  const shortNumberBySeq = useMemo(() => {
    const map = new Map<number, number>();
    if (!allCm) return map;
    let n = 0;
    for (const w of walls) {
      if (typeof w.lengthCm === 'number' && w.lengthCm <= 50) {
        n += 1;
        map.set(w.id, n);
      }
    }
    return map;
  }, [walls, allCm]);
  const closeSnapPx = Math.max(28, Math.min(size.w, size.h) * 0.12);

  const fit = useCallback(() => {
    const next = { scale: 1, tx: 0, ty: 0 };
    if (vertices.length >= 2) {
      const xs = vertices.map((p) => p.x);
      const ys = vertices.map((p) => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
      next.scale = Math.max(0.05, Math.min((size.w - PAD * 2) / w, (size.h - PAD * 2) / h, 4));
      next.tx = (size.w - w * next.scale) / 2 - minX * next.scale;
      next.ty = (size.h - h * next.scale) / 2 - minY * next.scale;
    }
    setView((v) =>
      Math.abs(v.scale - next.scale) < 1e-6 &&
      Math.abs(v.tx - next.tx) < 1e-6 &&
      Math.abs(v.ty - next.ty) < 1e-6 ? v : next,
    );
  }, [vertices, size]);

  useEffect(() => { fit(); }, [fit]);

  const zoomBy = (factor: number, cx = size.w / 2, cy = size.h / 2) => {
    setView((v) => {
      const scale = Math.max(0.05, Math.min(8, v.scale * factor));
      const k = scale / v.scale;
      return { scale, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
    });
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [size]);

  const localPoint = (e: React.PointerEvent<SVGSVGElement>): PointPx => {
    const origin = originRef.current ?? e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - origin.left, y: e.clientY - origin.top };
  };
  const modelPoint = (p: PointPx): PointPx => ({
    x: (p.x - view.tx) / view.scale,
    y: (p.y - view.ty) / view.scale,
  });

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    originRef.current = { left: rect.left, top: rect.top };
    const p = localPoint(e);
    pointersRef.current.set(e.pointerId, p);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (pointersRef.current.size === 2) {
      // Two fingers -> pinch zoom only; cancel any one-finger drawing.
      drawingRef.current = false;
      rawRef.current = [];
      setRaw([]);
      dragRef.current = null;
      setGhost(null);
      const [a, b] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        scale: view.scale, tx: view.tx, ty: view.ty,
        cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
      };
      return;
    }
    if (pointersRef.current.size > 2) return;

    if (mode === 'draw') {
      drawingRef.current = true;
      rawRef.current = [{ x: p.x - view.tx, y: p.y - view.ty }];
      setRaw(rawRef.current.slice());
      return;
    }

    // Edit mode: drag nearest corner to move adjacent walls (always orthogonal).
    const m = modelPoint(p);
    let best = -1;
    let bestD = 28 / view.scale;
    vertices.slice(0, -1).forEach((v, i) => {
      const d = Math.hypot(v.x - m.x, v.y - m.y);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0) {
      dragRef.current = { corner: best, start: m, last: m };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    const p = localPoint(e);
    const prevScreen = pointersRef.current.get(e.pointerId) ?? p;
    pointersRef.current.set(e.pointerId, p);

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const k = dist / pinchRef.current.dist;
      const scale = Math.max(0.05, Math.min(8, pinchRef.current.scale * k));
      const ratio = scale / pinchRef.current.scale;
      setView({
        scale,
        tx: cx - (pinchRef.current.cx - pinchRef.current.tx) * ratio + (cx - pinchRef.current.cx),
        ty: cy - (pinchRef.current.cy - pinchRef.current.ty) * ratio + (cy - pinchRef.current.cy),
      });
      return;
    }
    if (pointersRef.current.size !== 1) return;

    if (drawingRef.current) {
      const q = { x: p.x - view.tx, y: p.y - view.ty };
      const prev = rawRef.current[rawRef.current.length - 1];
      if (prev && Math.hypot(q.x - prev.x, q.y - prev.y) < 2) return;
      rawRef.current.push(q);
      setRaw(rawRef.current.slice());
      return;
    }
    if (dragRef.current && geometry) {
      const m = modelPoint(p);
      const dx = m.x - dragRef.current.start.x;
      const dy = m.y - dragRef.current.start.y;
      // Keep walls horizontal/vertical: snap corner movement to one axis.
      const preferX = Math.abs(dx) >= Math.abs(dy);
      const to = preferX
        ? { x: dragRef.current.start.x + dx, y: dragRef.current.start.y }
        : { x: dragRef.current.start.x, y: dragRef.current.start.y + dy };
      dragRef.current.last = to;
      setGhost({ from: dragRef.current.start, to });
      return;
    }
    // One-finger pan on empty canvas in edit mode.
    if (!dragRef.current) {
      setView((v) => ({ ...v, tx: v.tx + (p.x - prevScreen.x), ty: v.ty + (p.y - prevScreen.y) }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    if (drawingRef.current) {
      drawingRef.current = false;
      originRef.current = null;
      const result = orthogonalizePath(rawRef.current, { closeSnapPx });
      setRaw([]);
      if (result.closed && result.walls.length >= 3) {
        onStrokeComplete(result.walls.map((w) => ({ dir: w.dir, lengthPx: w.lengthPx })));
      }
      return;
    }
    if (dragRef.current) {
      const { corner, start, last } = dragRef.current;
      dragRef.current = null;
      setGhost(null);
      const moved = Math.hypot(last.x - start.x, last.y - start.y);
      if (moved * view.scale > 8) {
        // Two adjacent walls change; ask the user for both cm values, never guess.
        const prevSeq = corner === 0 ? Math.max(1, walls.length) : corner;
        onCornerDrag([prevSeq, corner + 1]);
      }
      return;
    }
    if (pointersRef.current.size === 0) originRef.current = null;
  };

  const path = vertices.length >= 2
    ? vertices.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') +
      (geometry?.closed ? ' Z' : '')
    : '';
  const gap = !geometry?.closed && vertices.length >= 2
    ? `M ${vertices[vertices.length - 1].x} ${vertices[vertices.length - 1].y} L ${vertices[0].x} ${vertices[0].y}`
    : '';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => zoomBy(1.25)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm" aria-label="Yaqinlashtirish">+</button>
        <button type="button" onClick={() => zoomBy(0.8)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm" aria-label="Uzoqlashtirish">−</button>
        <button type="button" onClick={fit} className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs text-stone-700">Ekranga moslash</button>
        <span className="ml-auto text-[11px] text-stone-500">
          {mode === 'draw' ? 'Bir barmoq: chizish · Ikki barmoq: zoom' : 'Burchakni surish · Bo‘sh joy: surish · Ikki barmoq: zoom'}
        </span>
      </div>

      <div ref={hostRef} className="rp-touch-surface h-72 w-full overflow-hidden rounded-2xl border-2 border-stone-300 bg-white sm:h-80">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="block h-full w-full"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="application"
          aria-label="Umumiy 2D xona chizmasi"
        >
          <defs>
            <pattern id="rp-canvas-grid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#f0efee" strokeWidth="1" />
            </pattern>
          </defs>
          <rect x="0" y="0" width={size.w} height={size.h} fill="url(#rp-canvas-grid)" />
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
            {!walls.length && !raw.length && (
              <text x={size.w / 2} y={size.h / 2} textAnchor="middle" fontSize="13" fill="#a8a29e">
                Xona konturini barmoq bilan chizing
              </text>
            )}
            {raw.length > 1 && (
              <path d={raw.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')}
                fill="none" stroke="#a8a29e" strokeWidth={3 / view.scale} strokeDasharray="6 5" />
            )}
            {raw.length > 0 && drawingRef.current && (
              <circle cx={raw[0].x} cy={raw[0].y} r={closeSnapPx / 2}
                fill="#ccfbf1" stroke="#0f766e" strokeWidth={2 / view.scale} />
            )}
            {path && <path d={path} fill="#ccfbf1" fillOpacity="0.25" stroke="#1c1917" strokeWidth={4 / view.scale} strokeLinejoin="round" />}
            {gap && <path d={gap} fill="none" stroke="#dc2626" strokeWidth={3 / view.scale} strokeDasharray="10 8" />}
            {ghost && (
              <line x1={ghost.from.x} y1={ghost.from.y} x2={ghost.to.x} y2={ghost.to.y}
                stroke="#0f766e" strokeWidth={4 / view.scale} strokeDasharray="8 6" />
            )}
            {(geometry?.walls ?? []).map((w) => {
              return (
                <line key={`hit-${w.seq}`}
                  x1={w.from.x} y1={w.from.y} x2={w.to.x} y2={w.to.y}
                  stroke="transparent" strokeWidth={20 / view.scale}
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => { e.stopPropagation(); onSelectWall(w.seq); }}
                />
              );
            })}
            {(geometry?.walls ?? []).map((w) => {
              const isActive = w.seq === activeSeq;
              const isSuspect = suspectSeqs.includes(w.seq);
              return (
                <line key={`w-${w.seq}`}
                  x1={w.from.x} y1={w.from.y} x2={w.to.x} y2={w.to.y}
                  stroke={isActive ? '#059669' : isSuspect ? '#dc2626' : '#1c1917'}
                  strokeWidth={(isActive ? 7 : 4) / view.scale}
                  strokeLinecap="round" pointerEvents="none"
                />
              );
            })}
            {(geometry?.walls ?? []).map((w, i) => {
              const pos = labels[i];
              if (!pos) return null;
              // Always use user-entered or auto-balanced cm, never traced pixels.
              const cw = walls[w.seq - 1];
              const shortNum = shortNumberBySeq.get(w.seq);
              const text = shortNum
                ? `#${shortNum} (${cw?.lengthCm} sm)`
                : `${DIR_ARROW[w.dir]} ${formatWallLengthLabel(cw?.lengthCm)}${cw?.auto ? ' avto' : ''}`;
              const isActive = w.seq === activeSeq;
              return (
                <text key={`lbl-${w.seq}`} x={pos.x} y={pos.y}
                  textAnchor="middle" dominantBaseline="central"
                  fontSize={13 / view.scale} fontWeight={isActive || shortNum ? 700 : 500}
                  fill={isActive ? '#047857' : shortNum ? '#b45309' : '#292524'}
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => { e.stopPropagation(); onSelectWall(w.seq); }}
                >
                  {text}
                </text>
              );
            })}
            {vertices.slice(0, -1).map((v, i) => (
              <circle key={`v-${i}`} cx={v.x} cy={v.y} r={4 / view.scale}
                fill="#ffffff" stroke="#0f766e" strokeWidth={2 / view.scale} pointerEvents="none" />
            ))}
          </g>
        </svg>
      </div>
      {!allCm && walls.length > 0 && (
        <p className="text-xs text-stone-500">
          Barcha o‘lchamlar kiritilgach chizma haqiqiy santimetr nisbatida ko‘rsatiladi. Hozircha faqat shakl, raqamlar o‘rnida „? sm“.
        </p>
      )}
    </div>
  );
}
