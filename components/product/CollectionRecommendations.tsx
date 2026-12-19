'use client';

import { Sparkles } from 'lucide-react';
import CarpetCard from '@/components/CarpetCard';
import { useRecommendations } from '@/hooks/useRecommendations';
import { getCollectionRecommendations } from '@/services/carpet.service';

type Props = { carpetId?: string };

export default function CollectionRecommendations({ carpetId }: Props) {
  const { data, loading } = useRecommendations(
    carpetId,
    getCollectionRecommendations,
    [],
  );

  if (!loading && data.length === 0) return null;

  return (
    <section className="rec-collection relative mt-14 overflow-hidden rounded-[2rem] border border-[#eadfc4] px-4 py-8 sm:px-8 sm:py-10">
      <div
        className="rec-collection-pattern pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
      <div className="relative">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#e3b04b]/40 bg-white/70 px-3 py-1 text-[10px] font-black uppercase tracking-[0.24em] text-[#a8750a]">
              <Sparkles size={11} /> Kolleksiya
            </p>
            <h2 className="mt-2 font-serif text-2xl font-bold text-[#2a2419] sm:text-3xl">
              Shu kolleksiyadagi gilamlar
            </h2>
            <p className="mt-1 text-xs font-medium text-[#7c6b4d] sm:text-sm">
              Bir xil dizayn oilasidagi boshqa o&apos;lcham va variantlar.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="overflow-hidden rounded-2xl border border-[#eadfcb] bg-white"
              >
                <div className="aspect-[4/5] animate-pulse bg-[#f3ead9]" />
                <div className="space-y-2 p-3">
                  <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#f3ead9]" />
                  <div className="h-3 w-4/5 animate-pulse rounded bg-[#f3ead9]" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {data.map((carpet) => (
              <CarpetCard key={carpet.id} carpet={carpet} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
