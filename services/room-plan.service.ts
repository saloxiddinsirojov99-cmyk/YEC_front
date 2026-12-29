import { api } from '@/services/api';

export type RoomPlanDir = 'R' | 'D' | 'L' | 'U';
export type VariantRole = 'BEST_FULL' | 'NEXT_FULL' | 'OPEN_LE_80';

export interface RoomPlanWallPayload {
  seq?: number;
  dir: RoomPlanDir;
  length: number | null;
  confidence?: number;
}

export interface RoomPlanCalculatePayload {
  walls: RoomPlanWallPayload[];
  patternType?: 'HTECH' | 'GULLIK' | 'UNSURE';
  patternConsent?: boolean;
  carpetId?: string;
}

export interface RollWidthOption {
  widthCm: number;
  availableLengthCm: number;
  minPricePerM2: number;
}

export interface OpenGap {
  side: 'TOP' | 'BOTTOM' | 'LEFT' | 'RIGHT';
  cm: number;
  spanCm: number;
}

export interface CutVariant {
  widthCm: number;
  orientation: 'ALONG_X' | 'ALONG_Y';
  mode: 'FULL' | 'SHAPED' | 'OPEN';
  cutLengthCm: number;
  reserveCm: number;
  paidAreaM2: number;
  coverageAreaM2: number;
  openAreaM2: number;
  scrapAreaM2: number;
  openGaps: OpenGap[];
  shapeCut: boolean;
  requiresPatternConsent: boolean;
  reserveTight: boolean;
  requiredWidthCm?: number;
  availableLengthCm?: number;
  pricePerM2: number;
  estimatedPrice: number;
  cutServiceFee: number;
  recommended: boolean;
  role?: VariantRole;
  isTestWidth?: boolean;
  diagramKey?: string;
}

export interface RejectedWidthInfo {
  widthCm: number;
  reason: 'SHORT_STOCK' | 'OPEN_TOO_WIDE';
  neededCm?: number;
  availableCm?: number;
  minOpenGapCm?: number;
}

export interface RollProductOption {
  id: string;
  name: string;
  patternType: string | null;
  widths: Array<{
    widthCm: number;
    pricePerM2: number;
    availableLengthCm: number;
  }>;
}

export interface PointCm {
  x: number;
  y: number;
}

export interface DiagramRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WallLabel {
  wallSeq: number;
  x: number;
  y: number;
  text: string;
  computed: boolean;
  short: boolean;
}

export interface ShortWallRef {
  number: number;
  wallSeq: number;
  dir: string;
  lengthCm: number;
  computed: boolean;
}

export interface PlanDiagram {
  polygon: PointCm[];
  wallLabels: WallLabel[];
  shortWalls: ShortWallRef[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface VariantDiagram {
  room: PointCm[];
  carpet: DiagramRect;
  openParts: DiagramRect[];
  cutParts: DiagramRect[];
  widthLabel: string;
  lengthLabel: string;
  maxOpenGapCm: number;
}

export interface CalculateRoomPlanResponse {
  plan: {
    unit: 'cm';
    walls: Array<{
      seq: number;
      dir: string;
      lengthCm: number;
      dx: number;
      dy: number;
      computed: boolean;
    }>;
    vertices: PointCm[];
    areaCm2: number;
    areaM2: number;
    bounds: {
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      widthCm: number;
      heightCm: number;
    };
  };
  planDiagram: PlanDiagram;
  rollWidths: number[];
  testWidths: number[];
  priceIsExact?: boolean;
  selectedProductName?: string | null;
  rejectedWidths?: RejectedWidthInfo[];
  variants: CutVariant[];
  variantDiagrams: Record<string, VariantDiagram>;
}

export interface VisionStatus {
  enabled: boolean;
  provider: string;
  model: string;
  maxFileSizeMb: number;
  rateLimitPerHour: number;
}

export interface VisionWallsResponse {
  unit: 'cm';
  walls: Array<{
    seq: number;
    dir: RoomPlanDir | 'S' | 'CURVE';
    length: number | null;
    toward?: RoomPlanDir[];
    confidence?: number;
  }>;
  provider: string;
  model: string;
  lowConfidenceSeqs: number[];
}

export async function fetchRollWidths(): Promise<RollWidthOption[]> {
  const { data } = await api.get<{ widths: RollWidthOption[] }>(
    '/room-plan/roll-widths',
  );
  return data.widths ?? [];
}

export async function fetchRollProducts(): Promise<RollProductOption[]> {
  const { data } = await api.get<{ products: RollProductOption[] }>(
    '/room-plan/products',
  );
  return data.products ?? [];
}

export async function fetchVisionStatus(): Promise<VisionStatus> {
  const { data } = await api.get<VisionStatus>('/room-plan/vision-status');
  return data;
}

export async function uploadRoomSketch(file: File): Promise<VisionWallsResponse> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post<VisionWallsResponse>('/room-plan/vision-walls', form);
  return data;
}

export async function retryRoomSketch(): Promise<VisionWallsResponse> {
  const { data } = await api.post<VisionWallsResponse>('/room-plan/vision-retry');
  return data;
}

export async function calculateRoomPlan(
  payload: RoomPlanCalculatePayload,
): Promise<CalculateRoomPlanResponse> {
  const { data } = await api.post<CalculateRoomPlanResponse>(
    '/room-plan/calculate',
    payload,
  );
  return data;
}

export function formatUzs(amount: number): string {
  return `${Math.round(amount).toLocaleString('uz-UZ').replace(/,/g, ' ')} so'm`;
}
