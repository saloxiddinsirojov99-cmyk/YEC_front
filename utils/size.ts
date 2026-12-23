/**
 * Single source of truth for how carpet sizes are displayed across YEC Market.
 *
 * `formatDimension`  -> READY carpets, ALWAYS in metres: "2.5x6", "2x3", "6".
 * `formatMeterageDimension` -> METRAJ (roll) dimensions in cm/m: "80 sm", "4 m".
 * `formatRollSize`   -> alias kept for roll width call sites.
 *
 * Decimal separator may be "." or ","; unit suffixes (sm/cm/m/m) are ignored.
 */

const trimNumber = (value: number): string => {
  if (!Number.isFinite(value)) return '';
  // Round to 2 decimals and drop trailing zeros: 2.50 -> "2.5", 6.00 -> "6".
  return String(Number(value.toFixed(2)));
};

const extractNumbers = (value: string | number | null | undefined): number[] => {
  if (value === null || value === undefined) return [];
  const raw = String(value).replace(/,/g, '.');
  const matches = raw.match(/\d+(?:\.\d+)?/g);
  if (!matches) return [];
  return matches
    .map((part) => Number(part))
    .filter((n) => Number.isFinite(n) && n > 0);
};

/**
 * READY carpet size -> canonical metre string.
 *
 * Rule: a dimension >= 50 is centimetres (divide by 100); a dimension < 50 is
 * already metres. Trailing zeros are trimmed.
 *   250x600 -> "2.5x6"; "2.50" -> "2.5"; "6.00" -> "6";
 *   "200 SM X 300 SM" -> "2x3"; "2,5x3,5" -> "2.5x3.5".
 */
export const formatDimension = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return '';
  const numbers = extractNumbers(value);
  if (numbers.length === 0) return String(value).trim();
  return numbers
    .map((n) => trimNumber(n >= 50 ? n / 100 : n))
    .join('x');
};

/**
 * METRAJ (roll) dimension -> human readable cm/m string. Input is centimetres.
 *
 * Rule (documented, consistent):
 *  - value >= 500 cm (above 5 m) -> metres: 600 -> "6 m"
 *  - exact whole metres (multiple of 100) -> metres: 400 -> "4 m"
 *  - otherwise (roll width) -> centimetres: 80 -> "80 sm", 120 -> "120 sm"
 */
export const formatMeterageDimension = (value: string | number | null | undefined): string => {
  const [n] = extractNumbers(value);
  if (n === undefined) return '';
  if (n >= 500 || n % 100 === 0) return `${trimNumber(n / 100)} m`;
  return `${trimNumber(n)} sm`;
};

/** Alias for roll width displays - same documented rules as metraj dimensions. */
export const formatRollSize = formatMeterageDimension;

/**
 * Convenience dispatcher: rolls keep the metraj representation while ready
 * carpets always render in metres.
 */
export const formatCarpetSize = (
  value: string | number | null | undefined,
  isRoll = false,
): string => {
  const formatted = isRoll ? formatRollSize(value) : formatDimension(value);
  // Keep non-numeric labels such as "ROLL" visible.
  return formatted || (value === null || value === undefined ? '' : String(value).trim());
};

export const parseAreaFromSize = (size: string): number | null => {
  if (!size) return null;

  const normalized = size.toLowerCase().replace(/,/g, '.');
  const matches = normalized.match(/\d+(\.\d+)?/g);
  if (!matches || matches.length === 0) return null;

  const numbers = matches.map((value) => Number(value)).filter((value) => Number.isFinite(value));
  if (numbers.length === 0) return null;

  if (numbers.length === 1) {
    const value = numbers[0];
    return value > 0 ? value : null;
  }

  const [rawA, rawB] = numbers;
  const hasCm = normalized.includes('cm') || normalized.includes('см');
  const useCm = hasCm || rawA > 20 || rawB > 20;
  const a = useCm ? rawA / 100 : rawA;
  const b = useCm ? rawB / 100 : rawB;
  const area = a * b;

  return area > 0 ? area : null;
};

export const normalizeSizeKey = (size: string): string => {
  if (!size) return '';

  const normalized = size.toLowerCase().replace(/,/g, '.');
  const matches = normalized.match(/\d+(\.\d+)?/g);
  if (!matches || matches.length === 0) return '';

  const numbers = matches
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (numbers.length === 0) return '';

  const sorted = [...numbers].sort((a, b) => a - b);
  const hasCm = normalized.includes('cm') || normalized.includes('\u0441\u043c');
  const useCm = hasCm || sorted.some((value) => value > 20);
  const normalizedDims = sorted.map((value) => (useCm ? value : value * 100));

  return normalizedDims.map((value) => Math.round(value)).join('x');
};

export const getPricePerM2 = (totalPrice: number | string, size: string): number | null => {
  const area = parseAreaFromSize(size);
  if (!area) return null;

  const price = Number(totalPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  return price / area;
};

export const isSizeComplete = (size: string | null | undefined): boolean => {
  if (!size) return true;
  const s = size.trim();
  if (!s) return true;
  const regex = /^\d+(\.\d+)?\s*[xX×\*]\s*\d+(\.\d+)?(\s*(sm|cm|m))?$/i;
  return regex.test(s);
};

export const parseDimensionsFromSize = (
  size: string
): { widthMm: number; lengthMm: number } => {
  const result = { widthMm: 0, lengthMm: 0 };
  if (!size) return result;

  const normalized = size.toLowerCase().replace(/,/g, '.');
  const matches = normalized.match(/\d+(\.\d+)?/g);
  if (!matches || matches.length < 2) return result;

  const numbers = matches
    .map((val) => Number(val))
    .filter((val) => Number.isFinite(val) && val > 0);
  if (numbers.length < 2) return result;

  const sorted = [...numbers].sort((a, b) => a - b);
  const [rawW, rawL] = sorted;

  const hasCm =
    normalized.includes('cm') ||
    normalized.includes('sm') ||
    normalized.includes('см');
  const hasM = normalized.includes('m') || normalized.includes('м');

  let useCm = false;
  let useM = false;

  if (hasCm) {
    useCm = true;
  } else if (hasM) {
    useM = true;
  } else {
    if (rawW >= 20 || rawL >= 20) {
      useCm = true;
    } else {
      useM = true;
    }
  }

  if (useCm) {
    result.widthMm = Math.round(rawW * 10);
    result.lengthMm = Math.round(rawL * 10);
  } else if (useM) {
    result.widthMm = Math.round(rawW * 1000);
    result.lengthMm = Math.round(rawL * 1000);
  }

  return result;
};
