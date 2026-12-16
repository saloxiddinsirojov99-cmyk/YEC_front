/**
 * Responsive product image delivery.
 *
 * Why this exists
 * ---------------
 * Product photos are stored as full-resolution JPEGs (~420 KB each) under
 * `/images/...` on the static origin. Cloudflare serves them with a long
 * `immutable` cache, but neither `/_next/image` (no sharp on Workers) nor
 * `/cdn-cgi/image/` (Image Resizing disabled) is available, so every phone was
 * downloading ~420 KB per card — roughly 8-10x more bytes than the card needs.
 *
 * This helper turns a stored path into a resized/WebP URL through an image CDN,
 * so a mobile card downloads ~30-50 KB instead of ~420 KB.
 *
 * Configuration (optional, no rebuild of logic needed):
 *   NEXT_PUBLIC_IMAGE_CDN_BASE   default: https://images.weserv.nl
 *   NEXT_PUBLIC_IMAGE_ORIGIN     default: https://yec-new-front.saloxiddinsirojov99.workers.dev
 *
 * To move to Cloudflare Image Resizing / Cloudflare Images later, point
 * NEXT_PUBLIC_IMAGE_CDN_BASE at that endpoint and adjust `buildOptimizedImageUrl`.
 * Every consumer falls back to the original URL if a CDN request fails, so the
 * catalogue keeps working even if the CDN is unreachable.
 */

const CDN_BASE = (process.env.NEXT_PUBLIC_IMAGE_CDN_BASE || 'https://images.weserv.nl').replace(/\/+$/, '');

const IMAGE_ORIGIN = (
  process.env.NEXT_PUBLIC_IMAGE_ORIGIN || 'https://yec-new-front.saloxiddinsirojov99.workers.dev'
).replace(/\/+$/, '');

/** Only product assets are optimised; other third-party images are left alone. */
const OPTIMIZABLE_RELATIVE = /^\/(images|uploads|hero|collections)\//;

/**
 * Absolute product-image hosts. In production `getImageUrl()` resolves stored
 * paths to the Cloudflare R2 public bucket (`pub-*.r2.dev`), which is R2's
 * rate-limited development endpoint — that is why photos arrived slowly.
 * Our own Worker origin and the Render backend (`/uploads/...`) are allowed too.
 */
const OPTIMIZABLE_ABSOLUTE =
  /^https?:\/\/(pub-[a-z0-9]+\.r2\.dev|[a-z0-9-]+\.workers\.dev|yec-market-backend\.onrender\.com)\//i;

export const DEFAULT_CARD_WIDTHS = [180, 320, 480, 720] as const;
export const DEFAULT_RECOMMENDED_WIDTHS = [160, 240, 360] as const;

export function isOptimizableImage(src?: string | null): src is string {
  if (typeof src !== 'string') return false;
  // Vector placeholders are already tiny and lose nothing when served as-is.
  if (!src || /\.svg(\?|$)/i.test(src)) return false;
  return OPTIMIZABLE_RELATIVE.test(src) || OPTIMIZABLE_ABSOLUTE.test(src);
}

/** Absolute, unoptimised URL of a stored path (used as the srcSet fallback). */
export function toAbsoluteImageUrl(src: string): string {
  if (!src) return src;
  if (/^(https?:)?\/\//i.test(src) || src.startsWith('data:')) return src;
  return `${IMAGE_ORIGIN}${src.startsWith('/') ? '' : '/'}${src}`;
}

/**
 * Build a single resized variant URL.
 * Returns the original `src` unchanged when the URL cannot be optimised.
 */
export function buildOptimizedImageUrl(src: string, width: number, quality = 70): string {
  if (!isOptimizableImage(src)) return src;

  const target = toAbsoluteImageUrl(src).replace(/^https?:\/\//i, '');
  const params = [
    `url=${encodeURIComponent(target)}`,
    `w=${Math.round(width)}`,
    `output=webp`,
    `q=${quality}`,
    'il', // progressive
  ];

  return `${CDN_BASE}/?${params.join('&')}`;
}

/**
 * Build a `srcSet` string with WebP variants.
 * Returns `undefined` when the image cannot be optimised so the plain `src` is used.
 */
export function buildImageSrcSet(
  src: string,
  widths: readonly number[] = DEFAULT_CARD_WIDTHS,
  quality = 70,
): string | undefined {
  if (!isOptimizableImage(src)) return undefined;
  return widths.map((width) => `${buildOptimizedImageUrl(src, width, quality)} ${width}w`).join(', ');
}
