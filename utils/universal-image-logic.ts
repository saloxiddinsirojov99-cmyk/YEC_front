/**
 * Pure state machine for UniversalImage retries and fallbacks.
 * <img> onError exposes no HTTP status (404 and 5xx are indistinguishable),
 * so every failed source gets at most MAX_IMAGE_RETRIES bounded retries
 * before advancing to the next source.
 */
export const MAX_IMAGE_RETRIES = 2;
export const IMAGE_RETRY_BACKOFF_MS = [300, 900] as const;

export type ImageLoadState = {
  sourceIndex: number;
  retryCount: number;
  loaded: boolean;
  failed: boolean;
};

export const INITIAL_IMAGE_LOAD_STATE: ImageLoadState = {
  sourceIndex: 0,
  retryCount: 0,
  loaded: false,
  failed: false,
};

/** Unique, non-empty candidate URLs in priority order. */
export function buildImageSourceChain(
  src?: string | null,
  fallbackSrc?: string | null,
  placeholderSrc?: string,
): string[] {
  const chain: string[] = [];
  for (const candidate of [src, fallbackSrc, placeholderSrc]) {
    const value = candidate?.trim();
    if (value && !chain.includes(value)) chain.push(value);
  }
  return chain;
}

/**
 * Changes the cache key so a transient failure is retried with a real new
 * network request. R2 serves the same immutable object (no transformation).
 */
export function withRetryParam(src: string, retryCount: number): string {
  if (retryCount <= 0 || /^(data:|blob:)/i.test(src)) return src;
  const hashIndex = src.indexOf('#');
  const beforeHash = hashIndex >= 0 ? src.slice(0, hashIndex) : src;
  const hash = hashIndex >= 0 ? src.slice(hashIndex) : '';
  const separator = beforeHash.includes('?') ? '&' : '?';
  return `${beforeHash}${separator}__retry=${retryCount}${hash}`;
}

export function resolveImageSrc(
  chain: readonly string[],
  state: ImageLoadState,
): string | null {
  const source = chain[state.sourceIndex];
  return source ? withRetryParam(source, state.retryCount) : null;
}

/** Returns the next state and delay, or null when the chain is exhausted. */
export function advanceImageOnError(
  chain: readonly string[],
  state: ImageLoadState,
): { next: ImageLoadState; delayMs: number } | null {
  if (state.retryCount < MAX_IMAGE_RETRIES) {
    return {
      next: {
        sourceIndex: state.sourceIndex,
        retryCount: state.retryCount + 1,
        loaded: false,
        failed: false,
      },
      delayMs: IMAGE_RETRY_BACKOFF_MS[state.retryCount],
    };
  }
  if (state.sourceIndex + 1 < chain.length) {
    return {
      next: {
        sourceIndex: state.sourceIndex + 1,
        retryCount: 0,
        loaded: false,
        failed: false,
      },
      delayMs: 0,
    };
  }
  return null;
}
