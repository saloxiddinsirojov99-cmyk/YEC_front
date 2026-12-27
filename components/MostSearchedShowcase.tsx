'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import type { Carpet } from '@/types/carpet';
import CarpetCard from '@/components/CarpetCard';

type Props = {
  carpets: Carpet[];
  loading?: boolean;
  variant?: 'mobile' | 'desktop';
  title?: string;
  eyebrow?: string;
  subtitle?: string;
  theme?: 'searched' | 'popular' | 'similar' | 'showroom';
  /** Hide the desktop prev/next buttons (used on the product page). */
  showArrows?: boolean;
  /** Cards per slide on phones (1 gives one card per slide). */
  perViewMobile?: number;
  /** Hard cap on rendered items (the carousel is designed for 10). */
  maxItems?: number;
  /** Optional override for the widest card on large screens. */
  maxSlideWidth?: number;
  /** Price fallback for ROLL cards without a real price. */
  priceFallback?: string;
  /** Hide the "Material" row when empty. */
  hideEmptyMaterial?: boolean;
};

const AUTO_MS = 3000;
const RESUME_MS = 4500;

export default function MostSearchedShowcase({
  carpets,
  loading = false,
  variant = 'mobile',
  title = "Eng ko'p qidirilgan",
  eyebrow = 'YEC tanlovi',
  subtitle = "Mijozlarimiz eng ko'p tanlayotgan premium gilamlar.",
  theme = 'searched',
  showArrows = true,
  perViewMobile = 2,
  maxItems = 10,
  maxSlideWidth,
  priceFallback,
  hideEmptyMaterial = false,
}: Props) {
  const isDesktop = variant === 'desktop';
  const shellClass =
    theme === 'popular'
      ? 'most-liked-showcase'
      : theme === 'similar'
        ? 'most-similar-showcase'
        : theme === 'showroom'
          ? 'most-showroom-showcase'
          : 'most-searched-showcase';
  const patternClass =
    theme === 'popular'
      ? 'ml-pattern'
      : theme === 'similar'
        ? 'msim-pattern'
        : theme === 'showroom'
          ? 'msr-pattern'
          : 'ms-pattern';
  const items = carpets.slice(0, maxItems);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [pos, setPos] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [dragDelta, setDragDelta] = useState(0);
  const [paused, setPaused] = useState(false);
  const startXRef = useRef(0);
  const dragDeltaRef = useRef(0);
  const movedRef = useRef(false);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const n = items.length;
  // Compact card proportions on every screen: 2 columns on phones, 3 on
  // tablets, 4 on laptops and 5 on very wide screens, with a hard cap so a
  // card never grows beyond the lower homepage sections.
  const perView =
    width >= 1536
      ? 5
      : width >= 1024
        ? 4
        : width >= 768
          ? 3
          : Math.max(1, perViewMobile);
  const maxSlideW =
    perView <= 1 ? width : (maxSlideWidth ?? (isDesktop ? 300 : 220));
  const slideW = width > 0 ? Math.min(width / perView, maxSlideW) : 0;
  const clones = Math.min(5, Math.max(1, n - 1));
  const canLoop = n > 1;

  const track = canLoop
    ? [...items.slice(n - clones), ...items, ...items.slice(0, clones)]
    : items;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
    // The slider container only mounts once products exist, so re-measure
    // when the data set arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  // Reset to the first real slide whenever the data set changes.
  useEffect(() => {
    setAnimate(false);
    setPos(clones);
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, [n, clones]);

  useEffect(() => {
    if (!canLoop || paused || dragging) return;
    const id = setInterval(() => setPos((prev) => prev + 1), AUTO_MS);
    return () => clearInterval(id);
  }, [canLoop, paused, dragging, n, clones]);

  useEffect(
    () => () => {
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
    },
    [],
  );

  const scheduleResume = () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), RESUME_MS);
  };

  const handleTransitionEnd = () => {
    if (!canLoop) return;
    if (pos >= n + clones) {
      setAnimate(false);
      setPos(pos - n);
    } else if (pos < clones) {
      setAnimate(false);
      setPos(pos + n);
    }
  };

  useEffect(() => {
    if (!animate) {
      const id = requestAnimationFrame(() => setAnimate(true));
      return () => cancelAnimationFrame(id);
    }
  }, [animate]);

  const onPointerDown = (event: React.PointerEvent) => {
    if (!canLoop) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    startXRef.current = event.clientX;
    dragDeltaRef.current = 0;
    movedRef.current = false;
    setDragging(true);
    setPaused(true);
    try {
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture is an optimisation; dragging still works without it.
    }
  };

  const onPointerMove = (event: React.PointerEvent) => {
    if (!dragging) return;
    const delta = event.clientX - startXRef.current;
    dragDeltaRef.current = delta;
    if (Math.abs(delta) > 8) movedRef.current = true;
    setDragDelta(delta);
  };

  const endDrag = () => {
    if (!dragging) return;
    // Read the distance from the ref: state may be stale inside this handler.
    const delta = dragDeltaRef.current;
    dragDeltaRef.current = 0;
    setDragging(false);
    setDragDelta(0);
    if (Math.abs(delta) > slideW * 0.15 && slideW > 0) {
      setAnimate(true);
      setPos((prev) => prev + (delta < 0 ? 1 : -1));
    }
    scheduleResume();
  };

  const go = (direction: -1 | 1) => {
    if (!canLoop) return;
    setPaused(true);
    setAnimate(true);
    setPos((prev) => prev + direction);
    scheduleResume();
  };

  const header = isDesktop ? (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-[#e3b04b]/40 bg-white/70 px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.3em] text-[#a8750a] backdrop-blur-sm">
          <Sparkles size={12} /> {eyebrow}
        </p>
        <h2 className="mt-4 font-serif text-4xl leading-tight text-[#2a2419] lg:text-5xl">
          {title}
        </h2>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#7c6b4d] lg:text-base">
          {subtitle}
        </p>
      </div>
      <div className="flex items-center gap-3">
        {showArrows ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Oldingi gilam"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e3b04b]/50 bg-white text-[#7a5203] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#e3b04b] hover:shadow-md active:scale-95"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Keyingi gilam"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e3b04b]/50 bg-white text-[#7a5203] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#e3b04b] hover:shadow-md active:scale-95"
            >
              <ChevronRight size={18} />
            </button>
          </>
        ) : null}
        <Link
          href="/carpets"
          className="group inline-flex items-center gap-2 rounded-full border border-[#e3b04b]/50 bg-white px-6 py-3 text-sm font-bold text-[#7a5203] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#e3b04b] hover:shadow-md"
        >
          Barchasi
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  ) : (
    <div className="mb-3 flex items-end justify-between gap-3 px-3">
      <div className="min-w-0">
        <p className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.2em] text-[#a8750a]">
          <Sparkles size={10} /> {eyebrow}
        </p>
        <h2 className="mt-0.5 font-serif text-lg font-bold leading-tight text-[#2a2419]">
          {title}
        </h2>
      </div>
      <Link
        href="/carpets"
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e3b04b]/50 bg-white/80 px-2.5 py-1 text-[10px] font-bold text-[#7a5203] active:scale-95"
      >
        Barchasi <ArrowRight size={11} />
      </Link>
    </div>
  );

  return (
    <section
      className={`${shellClass} relative overflow-hidden ${
        isDesktop ? 'border-y border-[#efe3cd] py-16 lg:py-20' : 'py-5'
      }`}
    >
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <div className="absolute -left-10 top-0 h-40 w-40 rounded-full bg-[#f6c445]/10 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-48 w-48 rounded-full bg-[#e88b1a]/[0.07] blur-3xl" />
        <div className={`${patternClass} absolute inset-0`} />
      </div>

      <div className={`relative z-10 ${isDesktop ? 'section-shell' : ''}`}>
        {header}

        {loading && items.length === 0 ? (
          <div className={`${isDesktop ? '' : 'px-3'} grid grid-cols-2 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4`}>
            {Array.from({ length: isDesktop ? 4 : 2 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-2xl border border-[#eadfcb] bg-white">
                <div className="aspect-square animate-pulse bg-[#f3ead9]" />
                <div className="space-y-2 p-2.5">
                  <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#f3ead9]" />
                  <div className="h-3 w-4/5 animate-pulse rounded bg-[#f3ead9]" />
                  <div className="h-8 w-full animate-pulse rounded-xl bg-[#f3ead9]" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="px-3 text-sm text-[#7c6b4d]">Hozircha gilamlar topilmadi.</p>
        ) : n === 1 ? (
          <div className={`${isDesktop ? '' : 'px-3'} flex`}>
            <div className="w-full max-w-[280px] shrink-0 px-1.5">
              <CarpetCard
                carpet={items[0]}
                priceFallback={priceFallback}
                hideEmptyMaterial={hideEmptyMaterial}
              />
            </div>
          </div>
        ) : (
          <div
            ref={containerRef}
            className={`touch-pan-y select-none overflow-hidden ${isDesktop ? '' : 'px-1.5'}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onDragStart={(event) => event.preventDefault()}
            onMouseEnter={() => isDesktop && setPaused(true)}
            onMouseLeave={() => {
              if (isDesktop) scheduleResume();
            }}
            onClickCapture={(event) => {
              if (movedRef.current) {
                event.preventDefault();
                event.stopPropagation();
                movedRef.current = false;
              }
            }}
            style={{ cursor: dragging ? 'grabbing' : canLoop ? 'grab' : 'default' }}
          >
            <div
              className="flex"
              style={{
                transform: `translate3d(${-(pos * slideW) + dragDelta}px, 0, 0)`,
                transition: animate && !dragging ? 'transform 700ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
                willChange: 'transform',
              }}
              onTransitionEnd={handleTransitionEnd}
            >
              {track.map((carpet, index) => (
                <div
                  key={`${carpet.id}-${index}`}
                  className="shrink-0 px-1.5"
                  style={{ width: slideW > 0 ? `${slideW}px` : `${100 / perView}%` }}
                >
                  <CarpetCard
                    carpet={carpet}
                    priceFallback={priceFallback}
                    hideEmptyMaterial={hideEmptyMaterial}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {isDesktop && items.length > 0 ? (
          <div className="mt-6 flex items-center justify-center gap-1.5">
            {items.map((item, index) => (
              <span
                key={item.id}
                className={`h-1.5 rounded-full transition-all ${
                  index === ((pos - clones) % n + n) % n ? 'w-6 bg-[#e88b1a]' : 'w-1.5 bg-[#e3b04b]/40'
                }`}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
