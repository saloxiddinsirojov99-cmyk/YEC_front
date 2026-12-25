'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEventHandler, SyntheticEvent } from 'react';
import {
  INITIAL_IMAGE_LOAD_STATE,
  advanceImageOnError,
  buildImageSourceChain,
  resolveImageSrc,
} from '@/utils/universal-image-logic';
import type { ImageLoadState } from '@/utils/universal-image-logic';

type ImageMode = 'natural' | 'frame';
type ImageFit = 'contain' | 'cover';

type UniversalImageProps = {
  /** Primary image URL (optimized URL when the optimizer is enabled). */
  src?: string | null;
  /** Tried after `src` and its retries fail, before the placeholder. */
  fallbackSrc?: string | null;
  /** Local placeholder used when every candidate fails. */
  placeholderSrc?: string;
  alt: string;
  /**
   * `natural` - the container is exactly as tall as the image (width driven),
   * so there is never a letterbox gap and the image is never distorted.
   * `frame` - the container follows the image's natural aspect ratio when
   * `fit="contain"`, so overlays (badges, buttons) can be positioned inside it.
   * With `fit="cover"` the frame keeps its `aspectRatio` (small thumbnails).
   */
  mode?: ImageMode;
  /** `contain` keeps the whole image visible, `cover` crops to fill the frame. */
  fit?: ImageFit;
  /** Initial aspect ratio for frame mode before the image loads, e.g. "4 / 5". */
  aspectRatio?: string;
  /** Classes for the outer container. */
  className?: string;
  /** Classes for the <img> itself. */
  imgClassName?: string;
  /** Inline styles forwarded to the <img> (e.g. zoom transform). */
  style?: CSSProperties;
  sizes?: string;
  srcSet?: string;
  priority?: boolean;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  decoding?: 'sync' | 'async' | 'auto';
  draggable?: boolean;
  width?: number;
  height?: number;
  onLoad?: () => void;
  onError?: () => void;
  onClick?: MouseEventHandler<HTMLImageElement>;
};

const DEFAULT_PLACEHOLDER = '/images/placeholder-carpet.svg';

/**
 * Universal image container.
 *
 * Renders a product image without distortion (`object-contain`) and without
 * white letterbox gaps. Transient load errors get at most two bounded retries
 * with backoff before advancing `src` -> `fallbackSrc` -> `placeholderSrc`.
 * Every image has isolated state, so one failure never blocks the others.
 */
export default function UniversalImage({
  src,
  fallbackSrc,
  placeholderSrc = DEFAULT_PLACEHOLDER,
  alt,
  mode = 'natural',
  fit = 'contain',
  aspectRatio = '4 / 5',
  className,
  imgClassName,
  style,
  sizes,
  srcSet,
  priority = false,
  loading,
  fetchPriority,
  decoding,
  draggable = false,
  width,
  height,
  onLoad,
  onError,
  onClick,
}: UniversalImageProps) {
  const chain = useMemo(
    () => buildImageSourceChain(src, fallbackSrc, placeholderSrc),
    [src, fallbackSrc, placeholderSrc],
  );
  const [state, setState] = useState<ImageLoadState>(INITIAL_IMAGE_LOAD_STATE);
  const currentSrc = resolveImageSrc(chain, state);
  const [ratio, setRatio] = useState<string>(aspectRatio);
  const stateRef = useRef<ImageLoadState>(state);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handledErrorRef = useRef<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const commitState = useCallback((next: ImageLoadState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Reset loading, error, retry count and pending timers when the source changes.
  useEffect(() => {
    clearTimer();
    handledErrorRef.current = null;
    commitState(INITIAL_IMAGE_LOAD_STATE);
    setRatio(aspectRatio);
  }, [src, fallbackSrc, placeholderSrc, aspectRatio, clearTimer, commitState]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const markLoaded = (img: HTMLImageElement) => {
    if (mode === 'frame' && fit === 'contain' && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
    }
    commitState({ ...stateRef.current, loaded: true, failed: false });
  };

  const scheduleNextFailure = useCallback(() => {
    const current = stateRef.current;
    const currentUrl = resolveImageSrc(chain, current) ?? '';
    const errorKey = `${currentUrl}|${current.sourceIndex}|${current.retryCount}`;
    if (handledErrorRef.current === errorKey) return;
    handledErrorRef.current = errorKey;

    clearTimer();
    const step = advanceImageOnError(chain, current);
    if (!step) {
      commitState({ ...current, loaded: true, failed: true });
      onError?.();
      return;
    }
    if (step.delayMs === 0) {
      commitState(step.next);
      return;
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      commitState(step.next);
    }, step.delayMs);
  }, [chain, clearTimer, commitState, onError]);

  const handleError = () => scheduleNextFailure();

  const handleLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    clearTimer();
    markLoaded(event.currentTarget);
    onLoad?.();
  };

  // A cached image (or one that failed before hydration) can complete before
  // React attaches onLoad/onError. Sync from the element itself once mounted.
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !img.complete) return;
    if (img.naturalWidth > 0) {
      markLoaded(img);
      onLoad?.();
    } else {
      scheduleNextFailure();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSrc, mode, fit, fallbackSrc, placeholderSrc, aspectRatio]);

  const frame = mode === 'frame';
  const fitClass = fit === 'cover' ? 'object-cover' : 'object-contain';
  const resolvedLoading = loading ?? (priority ? 'eager' : 'lazy');
  const resolvedFetchPriority = fetchPriority ?? (priority ? 'high' : 'low');
  const resolvedDecoding = decoding ?? (priority ? 'sync' : 'async');
  const isPrimarySource = state.sourceIndex === 0 && state.retryCount === 0;

  return (
    <div
      className={`${frame ? 'relative' : 'block'} min-w-0 max-w-full ${className ?? ''}`}
      style={frame ? { aspectRatio: ratio } : undefined}
    >
      {currentSrc ? (
        <img
          ref={imgRef}
          src={currentSrc}
          srcSet={isPrimarySource ? srcSet : undefined}
          sizes={isPrimarySource ? sizes : undefined}
          alt={alt}
          width={width}
          height={height}
          loading={resolvedLoading}
          fetchPriority={resolvedFetchPriority}
          decoding={resolvedDecoding}
          draggable={draggable}
          style={style}
          onLoad={handleLoad}
          onError={handleError}
          onClick={onClick}
          className={
            frame
              ? `absolute inset-0 block h-full w-full ${fitClass} transition-opacity duration-300 ${
                  state.loaded ? 'opacity-100' : 'opacity-0'
                } ${imgClassName ?? ''}`
              : `block h-auto max-w-full ${fitClass} transition-opacity duration-300 ${
                  state.loaded ? 'opacity-100' : 'opacity-0'
                } ${imgClassName ?? ''}`
          }
        />
      ) : null}
    </div>
  );
}
