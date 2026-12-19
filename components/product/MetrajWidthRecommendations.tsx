'use client';

import { useRouter } from 'next/navigation';
import { Ruler } from 'lucide-react';
import { useRecommendations } from '@/hooks/useRecommendations';
import { getMetrajWidthRecommendations } from '@/services/carpet.service';
import { formatPrice, getImageUrl } from '@/services/api';
import { getOptimizedImageUrl, getOptimizedSrcSet } from '@/utils/carpet-image';
import type { MetrajWidthItem } from '@/types/carpet';

type Props = { carpetId?: string };

function MetrajCard({ item }: { item: MetrajWidthItem }) {
  const router = useRouter();
  const resolved = getImageUrl(item.image);
  const optimized = getOptimizedImageUrl(resolved, 320);
  const srcSet = getOptimizedSrcSet(resolved, [160, 240, 320]);

  return (
    <article
      onClick={() => router.push(`/carpets/${item.id}`)}
      className="group flex cursor-pointer gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/85 p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative h-[88px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-emerald-50/70">
        <img
          src={optimized ?? resolved ?? ''}
          srcSet={srcSet}
          sizes="72px"
          alt={item.name}
          width={72}
          height={88}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h4 className="truncate text-[13px] font-bold leading-tight text-ink">
          {item.name}
        </h4>
        <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-wide text-ink/40">
          {item.designCode || item.uniqueCode || item.patternCode || 'YEC'}
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          <span className="rounded-full bg-emerald-100/80 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
            {item.widthCm} sm rulon
          </span>
          {item.availableLengthCm > 0 ? (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
              {(item.availableLengthCm / 100).toFixed(1)} m qoldi
            </span>
          ) : null}
        </div>
        <p className="mt-1 truncate text-[13px] font-black text-emerald-800">
          {formatPrice(item.pricePerM2)}
          <span className="ml-0.5 text-[9px] font-bold text-emerald-700/70">/m²</span>
        </p>
      </div>
    </article>
  );
}

export default function MetrajWidthRecommendations({ carpetId }: Props) {
  const { data, loading } = useRecommendations(
    carpetId,
    getMetrajWidthRecommendations,
    [],
  );

  if (!loading && data.length === 0) return null;

  return (
    <section className="rec-metraj relative mt-10 overflow-hidden rounded-[2rem] border border-emerald-900/10 px-4 py-8 sm:px-8 sm:py-10">
      <div
        className="rec-metraj-pattern pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
      <div className="relative">
        <div className="mb-6">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-white/70 px-3 py-1 text-[10px] font-black uppercase tracking-[0.24em] text-emerald-700">
            <Ruler size={11} /> Metraj
          </p>
          <h2 className="mt-2 font-serif text-2xl font-bold text-[#12312b] sm:text-3xl">
            Sizning o&apos;lchamingiz uchun metraj gilamlar
          </h2>
          <p className="mt-1 text-xs font-medium text-[#4b6b63] sm:text-sm">
            Kerakli kenglikdagi rulonlardan kesib beriladi.
          </p>
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {Array.from({ length: 2 }).map((_, groupIndex) => (
              <div key={groupIndex} className="space-y-2">
                <div className="h-4 w-40 animate-pulse rounded bg-emerald-100" />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 2 }).map((__, index) => (
                    <div
                      key={index}
                      className="flex gap-2.5 rounded-2xl border border-emerald-900/10 bg-white/70 p-2.5"
                    >
                      <div className="h-[88px] w-[72px] animate-pulse rounded-xl bg-emerald-100/70" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-3 w-3/4 animate-pulse rounded bg-emerald-100" />
                        <div className="h-2.5 w-1/2 animate-pulse rounded bg-emerald-100" />
                        <div className="h-3 w-2/3 animate-pulse rounded bg-emerald-100" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 md:gap-8">
            {data.map((group) => (
              <div key={group.key}>
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-black text-white">
                    {group.key}
                  </span>
                  <h3 className="text-sm font-black uppercase tracking-wide text-emerald-900">
                    {group.label}
                  </h3>
                </div>
                {group.items.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {group.items.map((item) => (
                      <MetrajCard key={item.id} item={item} />
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-dashed border-emerald-900/15 bg-white/50 px-4 py-6 text-center text-xs font-semibold text-emerald-800/60">
                    Bu kenglikdagi metraj gilamlar hozircha mavjud emas.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
