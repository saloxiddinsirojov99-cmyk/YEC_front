import type { Carpet } from '@/types/carpet';
import {
  API_BASE_URL,
  ASSETS_CDN_URL,
  BACKEND_ROOT_URL,
  getImageUrl,
} from '@/services/api';

/**
 * Fallback placeholder image shown when no carpet image is available.
 */
export const FALLBACK_CARPET_IMAGE = '/images/placeholder-carpet.svg';

/**
 * Normalizes a collection name into a URL-friendly slug.
 */
const normalizeCollectionSlug = (name: string): string =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Given a carpet object, return a primary image URL and an optional fallback.
 *
 * Priority:
 * 1. First image in `carpet.images` resolved via `getImageUrl`
 * 2. A design-code-based auto-mapped image
 * 3. FALLBACK_CARPET_IMAGE
 */
export function getPrimaryCarpetImage(carpet: Carpet): {
  primary: string;
  fallback: string | null;
} {
  const images = carpet.images ?? [];

  // Try to resolve the first image from the images array
  for (const raw of images) {
    const resolved = getImageUrl(raw);
    if (resolved) {
      // Use the second image (if any) as fallback
      const secondResolved =
        images.length > 1 ? getImageUrl(images[1]) : null;
      return {
        primary: resolved,
        fallback: secondResolved ?? FALLBACK_CARPET_IMAGE,
      };
    }
  }

  // Try auto-mapped image from patternCode or designCode
  const autoImage = getCollectionImageFromDesignCode(
    carpet.name,
    carpet.patternCode || carpet.designCode || undefined,
  );
  if (autoImage) {
    return { primary: autoImage, fallback: FALLBACK_CARPET_IMAGE };
  }

  return { primary: FALLBACK_CARPET_IMAGE, fallback: null };
}

/**
 * Attempts to build a public image path from a collection name and design code.
 *
 * Assumes images are stored in /images/collections/<slug>/<designCode>.jpg
 * Returns null if inputs are insufficient.
 */
export function getCollectionImageFromDesignCode(
  collectionName: string,
  designCode?: string,
): string | null {
  const slug = normalizeCollectionSlug(collectionName);
  if (!slug) return null;
  if (!designCode || !designCode.trim()) return null;

  const code = designCode.trim();
  return `/images/collections/${slug}/${code}.jpg`;
}

const OPTIMIZABLE_EXTENSION = /\.(jpe?g|png|webp|avif)(\?.*)?$/i;

/**
 * Returns true when the backend media endpoint can safely fetch and resize
 * this image (R2 CDN, local uploads or the backend itself).
 */
const isOptimizableSource = (url: string): boolean => {
  if (url.startsWith('/uploads/')) return true;
  if (!/^https?:\/\//i.test(url)) return false;
  if (!OPTIMIZABLE_EXTENSION.test(url)) return false;

  try {
    const host = new URL(url).hostname.toLowerCase();
    const assetsHost = (() => {
      try {
        return new URL(ASSETS_CDN_URL).hostname.toLowerCase();
      } catch {
        return '';
      }
    })();
    const backendHost = (() => {
      try {
        return new URL(BACKEND_ROOT_URL).hostname.toLowerCase();
      } catch {
        return '';
      }
    })();
    return (
      host.endsWith('.r2.dev') ||
      (assetsHost && host === assetsHost) ||
      (backendHost && host === backendHost) ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
};

export type OptimizedFormat = 'auto' | 'webp' | 'avif' | 'jpeg';

/**
 * Measured on production: the backend media optimizer takes 17-120 s on a
 * cold cache (AVIF encoding of the original), while the 426 KB R2 original
 * arrives in ~1.2 s and is cached immutably. Until the variants are
 * pre-generated, optimizing on demand makes images drastically slower, so the
 * original file is served instead. Flip to true once variants are pre-built.
 */
const IMAGE_OPTIMIZER_ENABLED = false;

/**
 * Builds a URL for the backend media optimizer. Falls back to the original
 * URL whenever optimization is not possible, so callers never render a broken
 * image because of this helper.
 */
export function getOptimizedImageUrl(
  url: string | null | undefined,
  width: number,
  format: OptimizedFormat = 'auto',
): string | null {
  if (!url) return null;
  if (!IMAGE_OPTIMIZER_ENABLED) return url;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:') || /\.svg(\?.*)?$/i.test(trimmed)) {
    return trimmed;
  }
  if (!isOptimizableSource(trimmed)) return trimmed;

  const safeWidth = Math.max(48, Math.min(2000, Math.round(width)));
  const params = new URLSearchParams({
    src: trimmed,
    w: String(safeWidth),
    f: format,
  });
  return `${API_BASE_URL}/media/image?${params.toString()}`;
}

/**
 * Builds a `srcSet` string for responsive image loading. Returns undefined
 * when none of the widths can be optimized.
 */
export function getOptimizedSrcSet(
  url: string | null | undefined,
  widths: number[],
  format: OptimizedFormat = 'auto',
): string | undefined {
  if (!url) return undefined;
  if (!IMAGE_OPTIMIZER_ENABLED) return undefined;
  const entries = widths
    .map((width) => {
      const optimized = getOptimizedImageUrl(url, width, format);
      return optimized ? `${optimized} ${width}w` : null;
    })
    .filter((entry): entry is string => Boolean(entry));
  return entries.length > 1 ? entries.join(', ') : undefined;
}
