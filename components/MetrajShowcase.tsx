'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Heart, Ruler } from 'lucide-react';
import type { Carpet } from '@/types/carpet';
import { formatPrice } from '@/services/api';
import { getPrimaryCarpetImage, FALLBACK_CARPET_IMAGE, getOptimizedImageUrl, getOptimizedSrcSet } from '@/utils/carpet-image';
import { getToken, isAuthInitializing } from '@/services/auth.service';
import { canUseStorage, safeGet } from '@/utils/safeStorage';
import { likeCarpet } from '@/services/like.service';

type Props = {
  carpets: Carpet[];
  loading?: boolean;
  variant?: 'mobile' | 'desktop';
};

/* ------------------------------------------------------------------ *
 * Decorative measuring tape + scissors (pure SVG + CSS animations)
 * ------------------------------------------------------------------ */

function MeasuringTape({ className = '' }: { className?: string }) {
  const ticks = Array.from({ length: 41 }, (_, index) => index);
  return (
    <svg
      className={`yec-tape ${className}`}
      viewBox="0 0 820 64"
      fill="none"
      aria-hidden="true"
    >
      <rect x="0" y="6" width="820" height="52" rx="12" fill="#f6c445" />
      <rect x="0" y="6" width="820" height="52" rx="12" stroke="#d99a12" strokeWidth="1.5" />
      <rect x="0" y="12" width="820" height="8" fill="#d99a12" opacity="0.55" />
      {ticks.map((tick) => {
        const x = 14 + tick * 19.6;
        const tall = tick % 5 === 0;
        return (
          <g key={tick}>
            <line x1={x} y1={22} x2={x} y2={tall ? 48 : 38} stroke="#7a5203" strokeWidth={tall ? 2 : 1.2} />
            {tall && tick % 10 === 0 ? (
              <text x={x + 3} y={47} fill="#7a5203" fontSize="11" fontWeight="700" fontFamily="monospace">
                {tick * 10}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function Scissors({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <g className="yec-scissor-blade yec-scissor-blade--a">
        <path d="M58 60 L18 20 L24 14 L64 54 Z" fill="#c9a06a" />
        <path d="M18 20 L24 14 L64 54 L58 60 Z" fill="#a9824f" />
        <ellipse cx="16" cy="104" rx="12" ry="15" stroke="#c9a06a" strokeWidth="7" />
        <path d="M26 92 L52 62" stroke="#c9a06a" strokeWidth="7" strokeLinecap="round" />
      </g>
      <g className="yec-scissor-blade yec-scissor-blade--b">
        <path d="M62 60 L102 20 L96 14 L56 54 Z" fill="#d8b079" />
        <path d="M102 20 L96 14 L56 54 L62 60 Z" fill="#b8905c" />
        <ellipse cx="104" cy="104" rx="12" ry="15" stroke="#d8b079" strokeWidth="7" />
        <path d="M94 92 L68 62" stroke="#d8b079" strokeWidth="7" strokeLinecap="round" />
      </g>
      <circle cx="60" cy="60" r="5" fill="#7a5203" />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Premium metraj product card
 * ------------------------------------------------------------------ */

function MetrajCard({ carpet, large = false }: { carpet: Carpet; large?: boolean }) {
  const router = useRouter();
  const imageCandidate = getPrimaryCarpetImage(carpet);
  const [imageSrc, setImageSrc] = useState(imageCandidate.primary);
  const [isLiked, setIsLiked] = useState(!!carpet.isLiked);
  const [likeCount, setLikeCount] = useState(
    typeof carpet.likes === 'number' ? carpet.likes : 0,
  );

  const rolls = ((carpet as any).rollInventories ?? []) as { widthCm: number }[];
  const widths = [...new Set(rolls.map((roll) => Number(roll.widthCm)))].sort(
    (a, b) => a - b,
  );
  const widthLabel =
    widths.length === 0
      ? null
      : widths.length === 1
        ? `${widths[0]} sm`
        : `${widths[0]}–${widths[widths.length - 1]} sm`;
  const price = Number(carpet.price);
  const detailHref = `/carpets/${carpet.slug || carpet.id}`;

  const handleLike = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isAuthInitializing()) return;
    const loggedIn =
      getToken() || (canUseStorage() && safeGet('yec_has_session') === 'true');
    if (!loggedIn) {
      router.push('/login');
      return;
    }
    const next = !isLiked;
    setIsLiked(next);
    setLikeCount((prev) => (next ? prev + 1 : Math.max(0, prev - 1)));
    const result = await likeCarpet(carpet.id);
    setIsLiked(result.liked);
    if (typeof result.count === 'number') setLikeCount(result.count);
  };

  return (
    <article
      className={`group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#eadfcb] bg-white transition-all duration-300 hover:-translate-y-0.5 hover:border-[#e3b04b]/60 hover:shadow-[0_16px_36px_-18px_rgba(122,82,3,0.45)] ${
        large ? 'md:rounded-[1.75rem]' : ''
      }`}
    >
      <Link
        href={detailHref}
        className="relative block aspect-[4/5] overflow-hidden bg-[#faf7f1]"
        aria-label={carpet.name}
      >
        <img
          src={getOptimizedImageUrl(imageSrc, 480) ?? imageSrc}
          srcSet={getOptimizedSrcSet(imageSrc, [240, 360, 480, 640])}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
          alt={carpet.name}
          width={400}
          height={500}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={(event) => {
            const img = event.currentTarget;
            if (img.dataset.fallbackApplied !== '1') {
              img.dataset.fallbackApplied = '1';
              img.removeAttribute('srcset');
              img.src = imageSrc;
              return;
            }
            if (imageCandidate.fallback && imageSrc !== imageCandidate.fallback) {
              setImageSrc(imageCandidate.fallback);
              return;
            }
            if (imageSrc !== FALLBACK_CARPET_IMAGE) setImageSrc(FALLBACK_CARPET_IMAGE);
          }}
          className="h-full w-full object-contain p-2 transition-transform duration-500 ease-out group-hover:scale-[1.04] sm:p-3"
        />

        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#7a5203]/85 px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-amber-50 backdrop-blur-sm sm:left-3 sm:top-3 sm:text-[9px]">
          <Ruler size={9} /> Rulon
        </span>

        <button
          type="button"
          onClick={handleLike}
          aria-label="Sevimlilarga qo'shish"
          aria-pressed={isLiked}
          className={`absolute right-2 top-2 inline-flex h-7 items-center gap-1 rounded-full px-2 text-[10px] font-bold shadow-md backdrop-blur-sm transition-all active:scale-90 sm:right-3 sm:top-3 sm:h-8 sm:px-2.5 ${
            isLiked
              ? 'bg-[#e88b1a] text-white'
              : 'bg-white/90 text-slate-500 hover:text-[#e88b1a]'
          }`}
        >
          <Heart size={12} fill={isLiked ? 'currentColor' : 'none'} />
          <span className="tabular-nums">{likeCount}</span>
        </button>

        {widthLabel ? (
          <span className="absolute bottom-2 left-2 rounded-md bg-white/90 px-1.5 py-0.5 text-[9px] font-bold text-[#7a5203] shadow-sm backdrop-blur-sm sm:bottom-3 sm:left-3 sm:text-[10px]">
            {widthLabel}
          </span>
        ) : null}
      </Link>

      <div className={`flex flex-1 flex-col gap-1 p-2.5 ${large ? 'md:gap-1.5 md:p-4' : 'sm:p-3'}`}>
        <p className="line-clamp-1 text-[9px] font-bold uppercase tracking-wider text-[#b08a4a]">
          {carpet.category?.name || 'Metraj'}
        </p>
        <h3
          className={`line-clamp-2 break-words font-semibold leading-snug text-[#2a2419] ${
            large ? 'text-[13px] md:text-[15px]' : 'text-[13px]'
          }`}
        >
          {carpet.name}
        </h3>

        <div className="mt-auto pt-1">
          <p className="text-[8px] font-bold uppercase tracking-wide text-[#b08a4a]">
            1 m² narxi
          </p>
          <p className="whitespace-nowrap text-[13px] font-black tabular-nums leading-tight text-[#2a2419] sm:text-sm md:text-base">
            {formatPrice(price)}
            <span className="text-[9px] font-bold text-[#8a7a5c]">/m²</span>
          </p>
        </div>

        <Link
          href={detailHref}
          className="mt-1.5 inline-flex h-8 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#f0a91d] to-[#f6c445] text-[10px] font-black uppercase tracking-wider text-[#3d2a00] shadow-sm transition-all hover:brightness-105 active:scale-[0.97] sm:h-9 sm:text-[11px]"
        >
          Batafsil
        </Link>
      </div>
    </article>
  );
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#eadfcb] bg-white">
      <div className="aspect-[4/5] animate-pulse bg-[#f3ead9]" />
      <div className="space-y-2 p-2.5 sm:p-3">
        <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#f3ead9]" />
        <div className="h-3 w-4/5 animate-pulse rounded bg-[#f3ead9]" />
        <div className="h-5 w-2/3 animate-pulse rounded bg-[#f3ead9]" />
        <div className="h-8 w-full animate-pulse rounded-xl bg-[#f3ead9]" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Section
 * ------------------------------------------------------------------ */

export default function MetrajShowcase({ carpets, loading = false, variant = 'mobile' }: Props) {
  const isDesktop = variant === 'desktop';
  const items = carpets.slice(0, isDesktop ? 8 : 4);
  const showSkeleton = loading && items.length === 0;

  if (isDesktop) {
    return (
      <section className="metraj-showcase metraj-showcase--desktop relative overflow-hidden border-y border-[#efe3cd] py-16 lg:py-20">
        <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
          <MeasuringTape className="absolute -top-1 left-0 w-[70%] opacity-[0.13] lg:w-[55%]" />
          <Scissors className="yec-scissors absolute right-[6%] top-10 w-32 opacity-[0.12] lg:top-16 lg:w-40" />
          <div className="absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-[#f6c445]/10 blur-3xl" />
        </div>

        <div className="section-shell relative z-10">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#e3b04b]/40 bg-white/70 px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.3em] text-[#a8750a] backdrop-blur-sm">
                <Ruler size={12} /> Metraj · Rulon kolleksiyasi
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-tight text-[#2a2419] lg:text-5xl">
                Metraj Gilamlar
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#7c6b4d] lg:text-base">
                Kerakli kenglik va uzunlikni tanlang — ustalarimiz aniq o&apos;lchangizga
                qarab kesib beradi. Narxlanish m² bo&apos;yicha.
              </p>
            </div>
            <Link
              href="/metraj-gilamlar"
              className="group inline-flex items-center gap-2 rounded-full border border-[#e3b04b]/50 bg-white px-6 py-3 text-sm font-bold text-[#7a5203] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#e3b04b] hover:shadow-md"
            >
              Barchasini ko&apos;rish
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Desktop gets 4 spacious cards per row; tablets 3. */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4 xl:gap-6">
            {showSkeleton
              ? Array.from({ length: 8 }).map((_, index) => <CardSkeleton key={index} />)
              : items.map((carpet) => <MetrajCard key={carpet.id} carpet={carpet} large />)}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="metraj-showcase relative overflow-hidden py-5">
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <MeasuringTape className="absolute -top-2 left-0 w-[85%] opacity-[0.10]" />
        <Scissors className="yec-scissors absolute right-1 top-3 w-14 opacity-[0.10]" />
      </div>

      <div className="relative z-10 px-3">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.2em] text-[#a8750a]">
              <Ruler size={10} /> Metraj · Rulon
            </p>
            <h2 className="mt-0.5 font-serif text-lg font-bold leading-tight text-[#2a2419]">
              Metraj gilamlar
            </h2>
          </div>
          <Link
            href="/metraj-gilamlar"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e3b04b]/50 bg-white/80 px-2.5 py-1 text-[10px] font-bold text-[#7a5203] active:scale-95"
          >
            Barchasi <ArrowRight size={11} />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {showSkeleton
            ? Array.from({ length: 4 }).map((_, index) => <CardSkeleton key={index} />)
            : items.map((carpet) => <MetrajCard key={carpet.id} carpet={carpet} />)}
        </div>
      </div>
    </section>
  );
}
