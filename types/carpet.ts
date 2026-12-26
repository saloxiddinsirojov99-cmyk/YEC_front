export type Category = {
  id: string;
  name: string;
};

export type SizeSuggestionOption = {
  kind: 'ROLL_CUT' | 'READY_ALTERNATIVE';
  label: string;
  message: string;
  widthMeters?: number;
  href?: string;
};

export type SizeSuggestion = {
  title: string;
  message: string;
  displayMeters: string;
  options: SizeSuggestionOption[];
};

export type UniversalSearchMeta = {
  mode: 'TEXT' | 'DIMENSION';
  query: string;
  normalizedQuery: string;
  correctedQuery: string | null;
  corrections: { from: string; to: string }[];
  dimension: {
    widthCm: number;
    lengthCm: number;
    widthMeters: number;
    lengthMeters: number;
    displayMeters: string;
    displayCm: string;
  } | null;
  groups: {
    key: string;
    label: string;
    hint: string;
    priority: number;
    total: number;
    startIndex: number;
  }[];
  suggestion: SizeSuggestion | null;
};

export type Carpet = {
  id: string;
  slug?: string;
  name: string;
  price: number | string;
  discountPercent?: number;
  size: string;
  material: string;
  description?: string | null;
  designCode?: string | null;
  images: string[];
  categoryId: string;
  category?: Category;
  stock: number;
  likes?: number;
  isLiked?: boolean;
  qo_shimchaKod?: number | null;
  type?: 'READY' | 'ROLL' | 'RETURN_ROLL' | 'RETURN_READY';
  rollInventories?: RollInventory[];
  variants?: Carpet[];
  designCodes?: string[];
  brand?: string | null;
  uniqueCode?: string;
  barcode?: string;
  patternCode?: string | null;
  productType?: 'METRAJ' | 'RUNNER' | 'READY';
  shape?: 'RECTANGLE' | 'OVAL' | 'CIRCLE';
  widthMm?: number;
  lengthMm?: number;
  weightKg?: number | string | null;
  pileHeight?: number | null;
  patternType?: 'HTECH' | 'GULLIK' | 'UNSURE' | null;
  createdAt: string;
};

export type RollInventory = {
  id: string;
  carpetId: string;
  widthCm: number;
  originalLengthCm: number;
  currentLengthCm: number;
  reservedLengthCm: number;
  pricePerM2: number | string;
};


export type CarpetKind = 'carpet' | 'prayer' | 'oval' | 'roll' | 'returned' | 'returned_roll' | 'returned_ready' | 'normal_roll' | 'normal_ready' | 'normal';

export type CarpetListResponse = {
  items: Carpet[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  search?: UniversalSearchMeta;
};

export type CarpetQuery = {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  size?: string;
  material?: string;
  kind?: CarpetKind;
  sortBy?: string;
  showAll?: boolean;
  raw?: boolean;
  collection?: string;
  excludeId?: string;
};

export type MetrajWidthItem = {
  id: string;
  name: string;
  designCode: string | null;
  uniqueCode: string | null;
  patternCode: string | null;
  image: string | null;
  images: string[];
  category: string | null;
  widthCm: number;
  availableLengthCm: number;
  pricePerM2: number;
  discountPercent: number;
};

export type MetrajWidthGroup = {
  key: string;
  label: string;
  targetWidthCm: number;
  widthCm: number | null;
  items: MetrajWidthItem[];
};
