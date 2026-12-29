'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  calculateRoomPlan,
  fetchRollProducts,
  fetchRollWidths,
  fetchVisionStatus,
  formatUzs,
  retryRoomSketch,
  uploadRoomSketch,
  type CalculateRoomPlanResponse,
  type CutVariant,
  type DiagramRect,
  type RollProductOption,
  type RollWidthOption,
  type RoomPlanDir,
  type RoomPlanWallPayload,
  type VariantDiagram,
  type VariantRole,
  type VisionStatus,
  type VisionWallsResponse,
} from '@/services/room-plan.service';
import { buildDiagramViewBox, buildPreviewDiagram } from '@/utils/room-plan-diagram';
import { DIR_LABEL, resolveAutoDimensions, resolvePreviewGeometry } from '@/utils/room-plan-geometry';
import type { TouchWallDraft } from '@/utils/room-plan-touch';
import RoomPlanCanvas, { type CanvasWall } from './RoomPlanCanvas';

const SIDE_LABEL: Record<string, string> = {
  TOP: 'tepa', BOTTOM: 'pastki', LEFT: 'chap', RIGHT: "o'ng",
};
const ROLE_LABEL: Record<VariantRole, string> = {
  BEST_FULL: 'Eng mos to‘liq', NEXT_FULL: 'Keyingi kattaroq to‘liq', OPEN_LE_80: 'Ochiq joy (≤ 80 sm)',
};
const MODE_LABEL: Record<CutVariant['mode'], string> = {
  FULL: "To'liq yopish", SHAPED: 'Shakl bo‘yicha kesish', OPEN: 'Ochiq joy bilan',
};
const LOW_CONFIDENCE = 0.75;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const NEXT_DIR: Record<RoomPlanDir, RoomPlanDir> = { R: 'D', D: 'L', L: 'U', U: 'R' };

function DiagramSvg({
  polygon, carpet, openParts, cutParts, labels, widthLabel, lengthLabel, title,
}: {
  polygon: Array<{ x: number; y: number }>;
  carpet?: DiagramRect;
  openParts?: DiagramRect[];
  cutParts?: DiagramRect[];
  labels?: Array<{ x: number; y: number; text: string; computed?: boolean; short?: boolean }>;
  widthLabel?: string;
  lengthLabel?: string;
  title: string;
}) {
  const rects = [carpet, ...(openParts ?? []), ...(cutParts ?? [])].filter(Boolean) as DiagramRect[];
  const viewBox = buildDiagramViewBox(rects, polygon, labels ?? []);
  const points = polygon;
  const path = points.length >= 3
    ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z'
    : '';
  return (
    <svg viewBox={viewBox} className="h-52 w-full rounded-xl border border-stone-200 bg-stone-50" role="img" aria-label={title}>
      <defs>
        <pattern id="rp-grid" width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#e7e5e4" strokeWidth="2" />
        </pattern>
        <pattern id="rp-hatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="16" height="16" fill="#ffffff" />
          <line x1="0" y1="0" x2="0" y2="16" stroke="#57534e" strokeWidth="5" />
        </pattern>
      </defs>
      <rect x="-100000" y="-100000" width="200000" height="200000" fill="url(#rp-grid)" />
      {carpet && <rect x={carpet.x} y={carpet.y} width={carpet.width} height={carpet.height} fill="#99f6e4" fillOpacity="0.75" stroke="#0f766e" strokeWidth="4" />}
      {(cutParts ?? []).map((r, i) => <rect key={`cut-${i}`} x={r.x} y={r.y} width={r.width} height={r.height} fill="url(#rp-hatch)" />)}
      {(openParts ?? []).map((r, i) => <rect key={`open-${i}`} x={r.x} y={r.y} width={r.width} height={r.height} fill="#fbbf24" fillOpacity="0.75" />)}
      {path && <path d={path} fill="none" stroke="#1c1917" strokeWidth="6" strokeLinejoin="round" />}
      {(labels ?? []).map((l, i) => (
        <text key={`lbl-${i}`} x={l.x} y={l.y} textAnchor="middle" dominantBaseline="central" fontSize="24"
          fontWeight={l.computed || l.short ? 700 : 500}
          fill={l.short ? '#b45309' : l.computed ? '#0f766e' : '#292524'}>{l.text}</text>
      ))}
      {widthLabel && <text x={0} y={-45} textAnchor="middle" fontSize="22" fontWeight="600" fill="#0f766e">{widthLabel}</text>}
      {lengthLabel && <text x={0} y={-15} textAnchor="middle" fontSize="20" fill="#44403c">{lengthLabel}</text>}
    </svg>
  );
}

function VariantCard({ variant, diagram, wallLabels, shortWalls, priceIsExact }: {
  variant: CutVariant;
  diagram?: VariantDiagram;
  wallLabels?: Array<{ x: number; y: number; text: string; computed?: boolean; short?: boolean }>;
  shortWalls: Array<{ number: number; lengthCm: number }>;
  priceIsExact?: boolean;
}) {
  const requiredWidth = variant.requiredWidthCm ?? (variant.widthCm + variant.reserveCm);
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white">
          {variant.role ? ROLE_LABEL[variant.role] : 'Variant'}
        </span>
        <span className="text-lg font-bold text-stone-900">{variant.widthCm} sm</span>
        {variant.isTestWidth && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800">Sinov: omborda yo‘q</span>}
      </div>
      <DiagramSvg title={`${variant.widthCm} sm variant chizmasi`} polygon={diagram?.room ?? []}
        carpet={diagram?.carpet} openParts={diagram?.openParts} cutParts={diagram?.cutParts}
        labels={wallLabels}
        widthLabel={diagram?.widthLabel} lengthLabel={diagram?.lengthLabel} />
      <div className="flex flex-wrap gap-3 text-[11px] text-stone-600">
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm bg-teal-300" /> gilam</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm bg-amber-400" /> ochiq joy</span>
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm border border-stone-500 bg-[repeating-linear-gradient(45deg,#fff,#fff_3px,#57534e_3px,#57534e_5px)]" /> kesiladigan qism</span>
      </div>
      <dl className="space-y-1 text-sm text-stone-700">
        <div className="flex justify-between gap-2"><dt>Rejim</dt><dd className="font-medium text-right">{MODE_LABEL[variant.mode]}</dd></div>
        <div className="flex justify-between gap-2"><dt>Kesim uzunligi</dt><dd>{variant.cutLengthCm} sm (+{variant.reserveCm} sm)</dd></div>
        <div className="flex justify-between gap-2"><dt>To‘lanadigan</dt><dd>{variant.paidAreaM2.toFixed(2)} m²</dd></div>
        <div className="flex justify-between gap-2"><dt>Qiyqim</dt><dd>{variant.scrapAreaM2.toFixed(2)} m² (mijozga)</dd></div>
        <div className="flex justify-between gap-2"><dt>1 m² narxi</dt><dd>{formatUzs(variant.pricePerM2)}{!priceIsExact ? ' dan' : ''}</dd></div>
        <div className="rounded-lg bg-white px-2.5 py-1.5 text-xs text-stone-600 border border-stone-200">
          {variant.widthCm} × {variant.cutLengthCm} sm = {variant.paidAreaM2.toFixed(2)} m² × {formatUzs(variant.pricePerM2)}
        </div>
        <div className="flex justify-between gap-2">
          <dt>{priceIsExact ? 'Narx' : 'Narx (taxminiy)'}</dt>
          <dd className="font-semibold">
            {priceIsExact ? formatUzs(variant.estimatedPrice) : `${formatUzs(variant.estimatedPrice)} dan boshlab`}
          </dd>
        </div>
        <div className="flex justify-between gap-2"><dt>Xizmat haqi</dt><dd>{variant.cutServiceFee === 0 ? 'Bepul' : formatUzs(variant.cutServiceFee)}</dd></div>
      </dl>
      {variant.openGaps.length > 0 && <p className="text-xs text-amber-800">Ochiq: {variant.openGaps.map((g) => `${g.cm} sm (${SIDE_LABEL[g.side]})`).join(', ')}</p>}
      {variant.reserveTight && (
        <p className="text-xs font-medium text-amber-800">
          Rulon eni xonaga teng, chetida zaxira qolmaydi. Usta tekshiradi.
          {' '}({requiredWidth} sm kerak, rulon {variant.widthCm} sm)
        </p>
      )}
      {variant.requiresPatternConsent && <p className="text-xs font-medium text-red-700">Roziligsiz kesilmaydi</p>}
      {shortWalls.length > 0 && <p className="text-[11px] text-stone-500">Qisqa devorlar: {shortWalls.map((s) => `#${s.number} = ${s.lengthCm} sm`).join(', ')}</p>}
    </article>
  );
}

export default function RoomPlanDrawer() {
  const [walls, setWalls] = useState<CanvasWall[]>([]);
  const [past, setPast] = useState<CanvasWall[][]>([]);
  const [future, setFuture] = useState<CanvasWall[][]>([]);
  const [mode, setMode] = useState<'draw' | 'edit'>('draw');
  const [askingSeq, setAskingSeq] = useState<number | null>(null);
  const [askValue, setAskValue] = useState('');
  const [pendingQueue, setPendingQueue] = useState<number[]>([]);
  const [forcedAskSeqs, setForcedAskSeqs] = useState<number[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [patternType, setPatternType] = useState<'HTECH' | 'GULLIK' | 'UNSURE'>('UNSURE');
  const [patternConsent, setPatternConsent] = useState(false);
  const [selectedCarpetId, setSelectedCarpetId] = useState<string>('');
  const [rollProducts, setRollProducts] = useState<RollProductOption[]>([]);
  const [result, setResult] = useState<CalculateRoomPlanResponse | null>(null);
  const [rollWidths, setRollWidths] = useState<RollWidthOption[]>([]);
  const [visionStatus, setVisionStatus] = useState<VisionStatus | null>(null);
  const [uploading, setUploading] = useState(false);
  const [visionFailed, setVisionFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [backendNotice, setBackendNotice] = useState<string | null>(null);


  useEffect(() => {
    void fetchVisionStatus()
      .then(setVisionStatus)
      .catch(() => {
        setVisionStatus({ enabled: false, provider: '', model: '', maxFileSizeMb: 8, rateLimitPerHour: 5 });
        setBackendNotice('Vision holati olinmadi: lokal backend ulanishini tekshiring. Qo‘lda chizish ishlaydi.');
      });
    void fetchRollWidths()
      .then(setRollWidths)
      .catch(() => setBackendNotice('Rulon enlari yuklanmadi: lokal backend ulanishini tekshiring.'));
    void fetchRollProducts()
      .then(setRollProducts)
      .catch(() => undefined);
  }, []);

  const commit = useCallback((next: CanvasWall[]) => {
    setPast((p) => [...p.slice(-29), walls]);
    setFuture([]);
    setWalls(next);
    setConfirmed(false);
    setResult(null);
    setError(null);
  }, [walls]);

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [walls, ...f]);
    setWalls(past[past.length - 1]);
    setPast(past.slice(0, -1));
    setConfirmed(false);
    setResult(null);
    setError(null);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, walls]);
    setWalls(future[0]);
    setFuture(future.slice(1));
    setConfirmed(false);
    setResult(null);
    setError(null);
  };

  const autoResult = useMemo(() => resolveAutoDimensions(
    walls.map((w) => ({ dir: w.dir, length: w.lengthCm })),
  ), [walls]);

  const effectiveWalls = useMemo(() => walls.map((w, i) => ({
    ...w,
    lengthCm: forcedAskSeqs.includes(w.id) ? null : autoResult.walls[i].length,
    auto: !forcedAskSeqs.includes(w.id) && autoResult.computedSeqs.includes(w.id),
  })), [walls, autoResult, forcedAskSeqs]);

  const strictGeometry = useMemo(() => resolvePreviewGeometry(
    effectiveWalls.map((w) => ({ dir: w.dir, length: w.lengthCm })),
    { strict: true },
  ), [effectiveWalls]);
  const suspectSeqs = strictGeometry.error?.suspectWallSeqs ?? autoResult.error?.suspectWallSeqs ?? [];
  const allEntered = walls.length >= 3 &&
    autoResult.error === null && forcedAskSeqs.length === 0;
  const missingSeqs = effectiveWalls.filter((w) => w.lengthCm === null).map((w) => w.id);

  const askNext = (from: number, list: CanvasWall[] = effectiveWalls) => {
    const next = list.find((w) => w.id >= from && w.lengthCm === null)
      ?? list.find((w) => w.lengthCm === null);
    setAskingSeq(next?.id ?? null);
    setAskValue(next?.lengthCm != null ? String(next.lengthCm) : '');
  };

  const handleStrokeComplete = (segments: TouchWallDraft[]) => {
    const next: CanvasWall[] = segments.map((s, i) => ({
      id: i + 1, dir: s.dir, lengthCm: null, lengthPx: s.lengthPx, source: 'touch',
    }));
    commit(next);
    setMode('edit');
    setPendingQueue([]);
    setForcedAskSeqs([]);
    setAskingSeq(1);
    setAskValue('');
    setUploadNotice('Kontur chizildi. Har bir o‘qda bitta devor noma’lum bo‘lsa avtomatik balanslanadi („avto“); qolganlarini santimetrda kiriting.');
  };

  const saveAsk = () => {
    if (askingSeq === null) return;
    const parsed = Number(askValue);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError('Uzunlik butun va musbat santimetr bo‘lishi kerak.');
      return;
    }
    const next = walls.map((w) => w.id === askingSeq ? { ...w, lengthCm: parsed } : w);
    const remainingForced = forcedAskSeqs.filter((s) => s !== askingSeq);
    setForcedAskSeqs(remainingForced);
    commit(next);
    setError(null);
    if (pendingQueue.length > 1) {
      const [_, ...rest] = pendingQueue;
      setPendingQueue(rest);
      setAskingSeq(rest[0] ?? null);
      setAskValue(rest[0] && next[rest[0] - 1]?.lengthCm != null ? String(next[rest[0] - 1].lengthCm) : '');
    } else {
      setPendingQueue([]);
      const nextAuto = resolveAutoDimensions(next.map((w) => ({ dir: w.dir, length: w.lengthCm })));
      const nextEffective = next.map((w, i) => ({
        ...w,
        lengthCm: remainingForced.includes(w.id) ? null : nextAuto.walls[i].length,
        auto: !remainingForced.includes(w.id) && nextAuto.computedSeqs.includes(w.id),
      }));
      askNext(askingSeq + 1, nextEffective);
    }
  };

  const selectWall = (seq: number) => {
    const w = effectiveWalls[seq - 1];
    if (!w) return;
    setMode('edit');
    setAskingSeq(seq);
    setAskValue(w.lengthCm == null ? '' : String(w.lengthCm));
    setError(null);
  };

  const handleCornerDrag = (seqs: number[]) => {
    const targets = seqs.filter((s) => s >= 1 && s <= walls.length);
    if (!targets.length) return;
    // Dragged walls must be confirmed by the user — never auto-computed.
    const next = walls.map((w) => targets.includes(w.id) ? { ...w, lengthCm: null } : w);
    setForcedAskSeqs(targets);
    commit(next);
    setMode('edit');
    setPendingQueue(targets);
    setAskingSeq(targets[0]);
    setAskValue('');
    setUploadNotice('Burchak surildi. O‘zgargan devorlarning yangi uzunligini santimetrda kiriting.');
  };

  const addWall = () => {
    const dir = walls.length ? NEXT_DIR[walls[walls.length - 1].dir] : 'R';
    const next = [...walls, { id: walls.length + 1, dir, lengthCm: null, source: 'manual' as const }];
    commit(next);
    setForcedAskSeqs([]);
    setMode('edit');
    setAskingSeq(next.length);
    setAskValue('');
  };

  const deleteWall = (seq: number) => {
    const next = walls.filter((w) => w.id !== seq).map((w, i) => ({ ...w, id: i + 1 }));
    setForcedAskSeqs((prev) => prev.filter((s) => s !== seq).map((s) => (s > seq ? s - 1 : s)));
    commit(next);
    setAskingSeq(null);
    setPendingQueue([]);
  };

  const updateWallField = (seq: number, patch: Partial<CanvasWall>) => {
    const next = walls.map((w) => w.id === seq ? { ...w, ...patch } : w);
    if (patch.lengthCm !== undefined) {
      setForcedAskSeqs((prev) => prev.filter((s) => s !== seq));
    }
    commit(next);
    if (patch.lengthCm !== undefined) {
      setAskingSeq(seq);
      setAskValue(patch.lengthCm == null ? '' : String(patch.lengthCm));
    }
  };

  const runCalculation = async (
    payloadWalls: CanvasWall[],
    consent: boolean,
    pType: 'HTECH' | 'GULLIK' | 'UNSURE',
    carpetId = selectedCarpetId,
  ) => {
    setLoading(true);
    setError(null);
    try {
      const payload: RoomPlanWallPayload[] = payloadWalls.map((w, i) => ({
        seq: i + 1, dir: w.dir, length: w.lengthCm,
      }));
      setResult(await calculateRoomPlan({
        walls: payload,
        patternType: pType,
        patternConsent: consent,
        ...(carpetId ? { carpetId } : {}),
      }));
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Hisoblashda xatolik yuz berdi.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmYes = () => {
    if (strictGeometry.error || !allEntered) {
      setError(strictGeometry.error?.message ?? 'Barcha devor uzunliklarini kiriting.');
      return;
    }
    setConfirmed(true);
    void runCalculation(effectiveWalls, patternConsent, patternType);
  };

  const applyVisionResult = (data: VisionWallsResponse) => {
    const next: CanvasWall[] = data.walls.map((w, i) => ({
      id: i + 1,
      dir: w.dir as RoomPlanDir,
      lengthCm: w.length, // AI o‘qiy olmagan bo‘lsa null -> "? sm" yoki "avto"
      source: 'vision',
      confidence: w.confidence,
    }));
    commit(next);
    setMode('edit');
    setPendingQueue([]);
    setForcedAskSeqs([]);
    const auto = resolveAutoDimensions(next.map((w) => ({ dir: w.dir, length: w.lengthCm })));
    const firstMissingIndex = next.findIndex((w, i) =>
      w.lengthCm === null && !auto.computedSeqs.includes(i + 1));
    setAskingSeq(firstMissingIndex >= 0 ? firstMissingIndex + 1 : null);
    setAskValue('');
    setVisionFailed(false);
    const low = data.lowConfidenceSeqs ?? [];
    setUploadNotice(
      `${data.provider} (${data.model}) devorlarni ajratdi. ` +
      (low.length ? `Past ishonchli devorlar: ${low.join(', ')}. ` : '') +
      'O‘qilmagan o‘lchamlar „? sm“ qo‘yildi; barchasini shu chizmada tahrirlashingiz mumkin.',
    );
  };

  const handleFileUpload = async (file?: File | null) => {
    if (!file) return;
    setUploadNotice(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_FILE_BYTES) {
      setError('Faqat JPEG/PNG/WebP, 8 MB gacha. Qo‘lda chizishga o‘ting.');
      return;
    }
    setUploading(true);
    setError(null);
    setVisionFailed(false);
    try {
      applyVisionResult(await uploadRoomSketch(file));
    } catch {
      // Simple message for the user; technical details stay in server logs.
      setError('AI hozir band. Qayta urinib ko‘ring yoki qo‘lda chizing.');
      setVisionFailed(true);
      setConfirmed(false);
      setResult(null);
    } finally {
      setUploading(false);
    }
  };

  // Retry uses the cached image on the backend — the file is NOT uploaded again.
  const handleVisionRetry = async () => {
    setUploading(true);
    setError(null);
    try {
      applyVisionResult(await retryRoomSketch());
    } catch {
      setError('AI hozir band. Qayta urinib ko‘ring yoki qo‘lda chizing.');
      setVisionFailed(true);
    } finally {
      setUploading(false);
    }
  };

  const previewDiagram = useMemo(
    () => buildPreviewDiagram(effectiveWalls.map((w) => ({ dir: w.dir, length: w.lengthCm ?? w.lengthPx ?? 60 }))),
    [effectiveWalls],
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-stone-900">Xona rejasi bo‘yicha gilam</h1>
          <p className="mt-2 text-stone-600">
            Barmoq bilan chizing, o‘lchamlarni kiriting yoki rasm yuklang — hammasi bitta 2D chizmada tahrirlanadi.
          </p>
        </div>
        <div className="rounded-full bg-stone-100 px-4 py-2 text-xs text-stone-600">
          Rulon enlari: {rollWidths.length ? rollWidths.map((w) => w.widthCm).join(', ') + ' sm' : 'yuklanmoqda...'}
        </div>
      </div>

      {visionStatus?.enabled && (
        <section className="mb-8 rounded-3xl border border-dashed border-teal-400 bg-teal-50/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">Rasm yuklash (Gemini Flash)</h2>
              <p className="text-xs text-stone-600">
                JPEG/PNG/WebP · 8 MB gacha · rasm saqlanmaydi · {visionStatus.model}
              </p>
            </div>
            <label className="cursor-pointer rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800">
              {uploading ? 'Tahlil qilinmoqda...' : 'Rasm yuklash'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading}
                onChange={(e) => { void handleFileUpload(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          {uploadNotice && <p className="mt-3 text-xs text-teal-900">{uploadNotice}</p>}
          {visionFailed && (
            <button type="button" disabled={uploading} onClick={() => void handleVisionRetry()}
              className="mt-3 rounded-xl border border-teal-600 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50">
              Qayta urinish
            </button>
          )}
        </section>
      )}

      <section className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-stone-900">1. Umumiy 2D xona chizmasi</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { setMode('draw'); setAskingSeq(null); }}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium ${mode === 'draw' ? 'bg-stone-900 text-white' : 'border border-stone-300 text-stone-700'}`}>
              Yangi kontur chizish
            </button>
            <button type="button" onClick={() => setMode('edit')}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium ${mode === 'edit' ? 'bg-stone-900 text-white' : 'border border-stone-300 text-stone-700'}`}>
              Tahrirlash
            </button>
            <button type="button" onClick={undo} disabled={!past.length} className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs disabled:opacity-40">Orqaga</button>
            <button type="button" onClick={redo} disabled={!future.length} className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs disabled:opacity-40">Oldinga</button>
            <button type="button" onClick={addWall} className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs">Devor qo‘shish</button>
            {askingSeq !== null && <button type="button" onClick={() => deleteWall(askingSeq)} className="rounded-xl border border-red-300 px-3 py-1.5 text-xs text-red-700">Devorni o‘chirish</button>}
          </div>
        </div>

        <RoomPlanCanvas
          walls={effectiveWalls}
          activeSeq={askingSeq}
          suspectSeqs={suspectSeqs}
          mode={mode}
          onStrokeComplete={handleStrokeComplete}
          onSelectWall={selectWall}
          onCornerDrag={handleCornerDrag}
        />

        {/* Guided wall-by-wall dimension prompt */}
        {askingSeq !== null && effectiveWalls[askingSeq - 1] && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
            <label className="text-sm font-semibold text-emerald-950" htmlFor="rp-ask">
              {askingSeq}-devor necha sm?
            </label>
            <input
              id="rp-ask"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={askValue}
              onChange={(e) => setAskValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveAsk(); }}
              placeholder="sm"
              autoFocus
              className="w-28 rounded-xl border border-emerald-400 bg-white px-3 py-2 text-base font-semibold text-stone-900 outline-none focus:ring-2 focus:ring-emerald-300"
            />
            <button type="button" onClick={saveAsk}
              className="rounded-xl bg-emerald-700 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
              Saqlash
            </button>
            <button type="button" onClick={() => { setAskingSeq(null); setPendingQueue([]); }}
              className="text-xs text-stone-600 hover:underline">
              Keyinroq
            </button>
            <span className="text-[11px] text-emerald-900/70">
              Chizmada tanlangan devor ajratilgan. O‘lchamni taxmin qilmayman.
            </span>
          </div>
        )}

        {/* Strict closure sums — never auto-corrected */}
        {autoResult.error && askingSeq === null && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
            <p className="font-semibold">{autoResult.error.message}</p>
          </div>
        )}

        {strictGeometry.error && allEntered && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
            <p className="font-semibold">{strictGeometry.error.message}</p>
            <p className="mt-1 text-xs">
              Devor raqamini bosib o‘lchamini o‘zgartiring; o‘ng/chap yoki tepa/past yig‘indilarini o‘zing to‘g‘rilamayman.
            </p>
          </div>
        )}

        {!strictGeometry.error && allEntered && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4">
            <div>
              <div className="font-semibold text-stone-900">Xona yuzasi: {strictGeometry.areaM2.toFixed(2)} m²</div>
              <p className="text-xs text-stone-600">Kontur yopiq. Endi kesim variantlarini hisoblash mumkin.</p>
            </div>
            <button type="button" disabled={loading} onClick={handleConfirmYes}
              className="rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
              Ha, hisobla
            </button>
          </div>
        )}

        {missingSeqs.length > 0 && askingSeq === null && (
          <p className="mt-3 text-xs text-amber-800">
            O‘lchami kiritilmagan devorlar: {missingSeqs.join(', ')} („? sm“). Raqamini bosib kiriting.
          </p>
        )}

        {/* Editable wall list */}
        {effectiveWalls.length > 0 && (
          <div className="mt-5 max-h-60 overflow-auto rounded-2xl border border-stone-100">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="bg-stone-50 text-stone-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Yo‘nalish</th>
                  <th className="px-3 py-2">Uzunlik (sm)</th>
                  <th className="px-3 py-2">Manba</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {effectiveWalls.map((w, i) => {
                  const low = typeof w.confidence === 'number' && w.confidence < LOW_CONFIDENCE;
                  const suspect = suspectSeqs.includes(w.id);
                  return (
                    <tr key={w.id} className={`border-t border-stone-100 ${w.id === askingSeq ? 'bg-emerald-50' : suspect ? 'bg-red-50/70' : ''}`}>
                      <td className="px-3 py-2 text-stone-500">{i + 1}</td>
                      <td className="px-3 py-2">
                        <select value={w.dir} onChange={(e) => updateWallField(w.id, { dir: e.target.value as RoomPlanDir })}
                          className="rounded-lg border border-stone-300 px-2 py-1 text-stone-900">
                          {(Object.keys(DIR_LABEL) as RoomPlanDir[]).map((d) => <option key={d} value={d}>{DIR_LABEL[d]}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input type="number" inputMode="numeric" min={1} step={1}
                          value={w.lengthCm ?? ''} onChange={(e) => updateWallField(w.id, {
                            lengthCm: e.target.value.trim() === '' ? null : Number(e.target.value),
                          })}
                          placeholder="? sm"
                          className={`w-24 rounded-lg border px-2 py-1 ${low ? 'border-amber-400 bg-amber-100' : suspect ? 'border-red-400' : 'border-stone-300'}`} />
                        {low && <span className="ml-2 text-xs font-medium text-amber-700">past ishonch</span>}
                        {w.auto && <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-800">avto</span>}
                      </td>
                      <td className="px-3 py-2 text-xs text-stone-500">
                        {w.source === 'touch' ? 'barmoq' : w.source === 'vision' ? 'AI' : 'qo‘lda'}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => deleteWall(w.id)} className="text-xs text-red-600 hover:underline">O‘chirish</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {previewDiagram.shortWalls.length > 0 && allEntered && (
          <p className="mt-2 text-xs text-stone-500">
            Qisqa devorlar: {previewDiagram.shortWalls.map((s) => `#${s.number} = ${s.lengthCm} sm`).join(', ')}
          </p>
        )}
      </section>

      {backendNotice && <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">{backendNotice}</div>}
      {error && <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {confirmed && result && (
        <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-stone-900">2. Tavsiyalar (ko‘pi bilan 3 ta)</h2>
              <p className="mt-1 text-sm text-stone-600">
                Tasdiqlangan yuz: {result.plan.areaM2.toFixed(2)} m²
                {result.testWidths.length > 0 && ` · Sinov enlari: ${result.testWidths.join(', ')} sm`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {rollProducts.length > 0 && (
                <label className="flex flex-col text-stone-600">
                  Mahsulot / naqsh
                  <select value={selectedCarpetId} onChange={(e) => {
                    const id = e.target.value;
                    setSelectedCarpetId(id);
                    const prod = rollProducts.find((p) => p.id === id);
                    const nextType: 'HTECH' | 'GULLIK' | 'UNSURE' =
                      prod?.patternType === 'HTECH' ? 'HTECH'
                        : prod?.patternType === 'GULLIK' ? 'GULLIK'
                          : patternType;
                    if (prod?.patternType === 'HTECH' || prod?.patternType === 'GULLIK') {
                      setPatternType(nextType);
                    }
                    void runCalculation(effectiveWalls, patternConsent, nextType, id);
                  }} className="mt-1 max-w-[240px] rounded-xl border border-stone-300 px-3 py-2 text-stone-900">
                    <option value="">Tanlanmagan (eng arzonidan)</option>
                    {rollProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatUzs(Math.min(...p.widths.map((w) => w.pricePerM2)))}/m²)
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex flex-col text-stone-600">
                Naqsh turi
                <select value={patternType} onChange={(e) => {
                  const value = e.target.value as 'HTECH' | 'GULLIK' | 'UNSURE';
                  setPatternType(value);
                  void runCalculation(effectiveWalls, patternConsent, value);
                }} className="mt-1 rounded-xl border border-stone-300 px-3 py-2 text-stone-900">
                  <option value="UNSURE">Noma’lum (gullik kabi)</option>
                  <option value="HTECH">HTECH</option>
                  <option value="GULLIK">Gullik</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-5 text-stone-700">
                <input type="checkbox" checked={patternConsent} onChange={(e) => {
                  setPatternConsent(e.target.checked);
                  void runCalculation(effectiveWalls, e.target.checked, patternType);
                }} className="h-4 w-4" />
                <span className="max-w-[220px] text-xs">Gullik naqshini kesishga roziman (qaytarib olinmaydi)</span>
              </label>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-3">
            {result.variants.map((v) => (
              <VariantCard key={v.diagramKey ?? `${v.widthCm}-${v.mode}`} variant={v}
                diagram={v.diagramKey ? result.variantDiagrams[v.diagramKey] : undefined}
                wallLabels={result.planDiagram.wallLabels}
                shortWalls={result.planDiagram.shortWalls}
                priceIsExact={result.priceIsExact} />
            ))}
          </div>
          {(() => {
            const shortStock = (result.rejectedWidths ?? []).filter((r) => r.reason === 'SHORT_STOCK');
            const tooOpen = (result.rejectedWidths ?? []).filter((r) => r.reason === 'OPEN_TOO_WIDE');
            return (
              <div className="mt-4 space-y-2">
                {shortStock.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="font-semibold">Omborda qoldiq yetarli emas: </span>
                    {shortStock.map((s) => `${s.widthCm} sm en uchun ${s.neededCm} sm kerak, omborda ${s.availableCm} sm bor`).join('; ')}.
                  </div>
                )}
                {tooOpen.length > 0 && (
                  <p className="text-xs text-stone-600">
                    Boshqa enlar ({tooOpen.map((t) => `${t.widthCm} sm`).join(', ')}) chiqmadi: bitta bo‘lakda ochiq qoladigan joy 80 sm dan katta (chokli ulash qilinmaydi).
                  </p>
                )}
              </div>
            );
          })()}
          <p className="mt-4 text-xs text-stone-500">Narx va xizmat haqi yakuniy buyurtmada server tomonidan qayta hisoblanadi.</p>
        </section>
      )}
    </div>
  );
}
