'use client';

import { useEffect, useRef, useState } from 'react';

type ImageMode = 'natural' | 'frame';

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
   * `frame` - the container follows the image's natural aspect ratio too, but
   * overlays (badges, buttons) can be positioned inside it.
   */
  mode?: ImageMode;
  /** Initial aspect ratio for frame mode before the image loads, e.g. "4 / 5". */
  aspectRatio?: string;
  /** Classes for the outer container. */
  className?: string;
  /** Classes for the <img> itself. */
  imgClassName?: string;
  sizes?: string;
  srcSet?: string;
  priority?: boolean;
  draggable?: boolean;
  width?: number;
  height?: number;
  onLoad?: () => void;
  onError?: () => void;
};

const DEFAULT_PLACEHOLDER = '/images/placeholder-carpet.svg';

/**
 * Universal image container.
 *
 * Renders a product image without distortion (`object-contain`) and without
 * white letterbox gaps: the container adopts the image's natural aspect ratio
 * as soon as it loads (`min-w-0 max-w-full` keeps it inside flex/grid layouts).
 * A fallback chain (`src` -> `fallbackSrc` -> placeholder) prevents broken
 * images, and a fade-in hides the swap.
 */
export default function UniversalImage({
  src,
  fallbackSrc,
  placeholderSrc = DEFAULT_PLACEHOLDER,
  alt,
  mode = 'natural',
  aspectRatio = '4 / 5',
  className,
  imgClassName,
  sizes,
  srcSet,
  priority = false,
  draggable = false,
  width,
  height,
  onLoad,
  onError,
}: UniversalImageProps) {
  const [currentSrc, setCurrentSrc] = useState<string | null>(src ?? null);
  const [ratio, setRatio] = useState<string>(aspectRatio);
  const [loaded, setLoaded] = useState(false);
  const exhausted = useRef(false);

  useEffect(() => {
    setCurrentSrc(src ?? null);
    setRatio(aspectRatio);
    setLoaded(false);
    exhausted.current = false;
  }, [src, aspectRatio]);

  const handleError = () => {
    if (exhausted.current) return;
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
      return;
    }
    if (currentSrc !== placeholderSrc) {
      setCurrentSrc(placeholderSrc);
      return;
    }
    exhausted.current = true;
    setLoaded(true);
    onError?.();
  };

  const handleLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const img = event.currentTarget;
    if (mode === 'frame' && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
    }
    setLoaded(true);
    onLoad?.();
  };

  const frame = mode === 'frame';

  return (
    <div
      className={`${frame ? 'relative' : 'block'} min-w-0 max-w-full overflow-hidden ${className ?? ''}`}
      style={frame ? { aspectRatio: ratio } : undefined}
    >
      {currentSrc ? (
        <img
          src={currentSrc}
          srcSet={srcSet}
          sizes={sizes}
          alt={alt}
          width={width}
          height={height}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'low'}
          decoding={priority ? 'sync' : 'async'}
          draggable={draggable}
          onLoad={handleLoad}
          onError={handleError}
          className={
            frame
              ? `absolute inset-0 block h-full w-full object-contain transition-opacity duration-300 ${
                  loaded ? 'opacity-100' : 'opacity-0'
                } ${imgClassName ?? ''}`
              : `block h-auto w-full max-w-full object-contain transition-opacity duration-300 ${
                  loaded ? 'opacity-100' : 'opacity-0'
                } ${imgClassName ?? ''}`
          }
        />
      ) : null}
    </div>
  );
}
