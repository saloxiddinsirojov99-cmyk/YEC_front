'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEventHandler, SyntheticEvent } from 'react';

type ImageMode = 'natural' | 'frame';
type ImageFit = 'contain' | 'cover';

type UniversalImageProps = {
  /** Primary image URL. */
  src?: string | null;
  /** Tried after `src` fails, before the placeholder. */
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
 * white letterbox gaps: the container adopts the image's natural aspect ratio
 * as soon as it loads. A fallback chain (`src` -> `fallbackSrc` -> placeholder)
 * prevents broken images, and a fade-in hides the swap.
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
  const [currentSrc, setCurrentSrc] = useState<string | null>(src ?? null);
  const [ratio, setRatio] = useState<string>(aspectRatio);
  const [loaded, setLoaded] = useState(false);
  const exhausted = useRef(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setCurrentSrc(src ?? null);
    setRatio(aspectRatio);
    setLoaded(false);
    exhausted.current = false;
  }, [src, fallbackSrc, aspectRatio]);

  const markLoaded = (img: HTMLImageElement) => {
    if (mode === 'frame' && fit === 'contain' && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
    }
    setLoaded(true);
  };

  const advanceFallback = (): boolean => {
    if (exhausted.current) return false;
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
      return true;
    }
    if (currentSrc !== placeholderSrc) {
      setCurrentSrc(placeholderSrc);
      return true;
    }
    exhausted.current = true;
    setLoaded(true);
    return false;
  };

  const handleError = () => {
    if (advanceFallback()) return;
    onError?.();
  };

  const handleLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    markLoaded(event.currentTarget);
    onLoad?.();
  };

  // A cached image can finish loading before React hydrates and attaches
  // onLoad, which would leave it invisible (opacity-0) and the frame at its
  // initial ratio. Sync from the element itself once mounted.
  useEffect(() => {
    const img = imgRef.current;
    if (!img || !img.complete) return;
    if (img.naturalWidth > 0) {
      markLoaded(img);
      onLoad?.();
    } else if (currentSrc) {
      if (!advanceFallback()) onError?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSrc, mode, fit, fallbackSrc, aspectRatio]);

  const frame = mode === 'frame';
  const fitClass = fit === 'cover' ? 'object-cover' : 'object-contain';
  const resolvedLoading = loading ?? (priority ? 'eager' : 'lazy');
  const resolvedFetchPriority = fetchPriority ?? (priority ? 'high' : 'low');
  const resolvedDecoding = decoding ?? (priority ? 'sync' : 'async');
  const isPrimarySource = currentSrc === src;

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
                  loaded ? 'opacity-100' : 'opacity-0'
                } ${imgClassName ?? ''}`
              : `block h-auto max-w-full ${fitClass} transition-opacity duration-300 ${
                  loaded ? 'opacity-100' : 'opacity-0'
                } ${imgClassName ?? ''}`
          }
        />
      ) : null}
    </div>
  );
}
