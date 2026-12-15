'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Check, Copy, MapPin, Phone, Sparkles } from 'lucide-react';
import CarpetList from '@/components/CarpetList';
import type { Carpet, Category } from '@/types/carpet';
import { getImageUrl } from '@/services/api';
import { getPrimaryCarpetImage } from '@/utils/carpet-image';

const FALLBACK_CATEGORY_IMAGE =
  'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=900&q=80';

type MobileHomeViewProps = {
  loading: boolean;
  heroSlides: Carpet[];
  latestCarpets: Carpet[];
  mostSearchedCarpets: Carpet[];
  popularCarpets: Carpet[];
  prayerMats: Carpet[];
  ovalCarpets: Carpet[];
  rollCarpets: Carpet[];
  categories: Category[];
  categoryCarpets: Record<string, Carpet | undefined>;
  copied: string | null;
  onCopyPhone: (phone: string) => void;
};

function SectionHeader({ title, href }: { title: string; href: string }) {
  return (
    <div className="mb-3 flex items-center justify-between px-3">
      <h2 className="font-serif text-lg font-bold tracking-tight text-ink">{title}</h2>
      <Link
        href={href}
        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary active:scale-95"
      >
        Barchasi <ArrowRight size={12} />
      </Link>
    </div>
  );
}

const quickShortcuts = [
  { href: '/carpets', label: 'Barchasi', badge: 'Katalog' },
  { href: '/yangi-gilamlar', label: 'Yangi', badge: 'New' },
  { href: '/mashhur-gilamlar', label: 'Mashhur', badge: 'Top' },
  { href: '/joynamozlar', label: 'Joynamoz', badge: 'Maxsus' },
  { href: '/ovalni-gilamlar', label: 'Oval', badge: 'Shakl' },
  { href: '/metraj-gilamlar', label: 'Metraj', badge: 'Rulon' },
];

export default function MobileHomeView({
  loading,
  heroSlides,
  latestCarpets,
  mostSearchedCarpets,
  popularCarpets,
  prayerMats,
  ovalCarpets,
  rollCarpets,
  categories,
  categoryCarpets,
  copied,
  onCopyPhone,
}: MobileHomeViewProps) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const featuredSlides = heroSlides.slice(0, 4);
  const activeHero = featuredSlides[activeSlideIndex] || featuredSlides[0] || latestCarpets[0];
  const heroImage = activeHero ? getImageUrl(getPrimaryCarpetImage(activeHero).primary) : '';

  return (
    <div className="md:hidden space-y-6 bg-[#fbfbfd] pb-8">
      {/* 1. Compact Mobile Hero Banner */}
      <section className="px-3 pt-3">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0f172a] p-4 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <Sparkles size={11} /> YEC Market
              </span>
              <h1 className="font-serif text-xl font-bold leading-tight text-white line-clamp-2">
                {activeHero ? activeHero.name : 'Uyingiz uchun premium gilamlar'}
              </h1>
              <p className="text-xs text-slate-300 line-clamp-2">
                {activeHero?.category?.name
                  ? `${activeHero.category.name} • Toshkent bo'ylab tezkor yetkazib berish`
                  : "Toshkentdagi eng sara klassik va zamonaviy gilamlar to'plami"}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href="/carpets"
                  className="inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white shadow-sm active:scale-95"
                >
                  Katalog
                </Link>
                {activeHero ? (
                  <Link
                    href={`/carpets/${activeHero.id}`}
                    className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white backdrop-blur-sm active:scale-95"
                  >
                    Batafsil
                  </Link>
                ) : null}
              </div>
            </div>

            {heroImage ? (
              <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-white/95 p-1 shadow-md">
                <img
                  src={heroImage}
                  alt={activeHero?.name || 'YEC Market'}
                  fetchPriority="high"
                  loading="eager"
                  className="h-full w-full rounded-lg object-contain"
                />
              </div>
            ) : (
              <div className="h-28 w-24 shrink-0 animate-pulse rounded-xl bg-white/10" />
            )}
          </div>

          {featuredSlides.length > 1 ? (
            <div className="mt-3 flex items-center justify-center gap-1.5">
              {featuredSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlideIndex(idx)}
                  aria-label={`Slayd ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === activeSlideIndex ? 'w-5 bg-primary' : 'w-1.5 bg-white/30'
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* 2. Quick Categories Horizontal Strip */}
      <section>
        <div className="flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {quickShortcuts.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex shrink-0 flex-col items-start justify-between rounded-xl border border-slate-200/90 bg-white px-3 py-2 shadow-sm active:scale-95 min-w-[92px]"
            >
              <span className="text-[9px] font-bold uppercase tracking-wider text-primary">
                {item.badge}
              </span>
              <span className="mt-0.5 text-xs font-bold text-ink">{item.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Yangi gilamlar (2-column grid) */}
      <section>
        <SectionHeader title="Yangi gilamlar" href="/yangi-gilamlar" />
        <div className="px-3">
          <CarpetList
            carpets={latestCarpets.slice(0, 6)}
            loading={loading && latestCarpets.length === 0}
            priorityCount={2}
          />
        </div>
      </section>

      {/* 4. Eng ko'p qidirilgan gilamlar (2-column grid) */}
      {(loading || mostSearchedCarpets.length > 0) && (
        <section>
          <SectionHeader title="Eng ko'p qidirilgan" href="/carpets" />
          <div className="px-3">
            <CarpetList
              carpets={mostSearchedCarpets.slice(0, 4)}
              loading={loading && mostSearchedCarpets.length === 0}
            />
          </div>
        </section>
      )}

      {/* 5. Mashhur gilamlar (2-column grid) */}
      {(loading || popularCarpets.length > 0) && (
        <section>
          <SectionHeader title="Mashhur gilamlar" href="/mashhur-gilamlar" />
          <div className="px-3">
            <CarpetList
              carpets={popularCarpets.slice(0, 4)}
              loading={loading && popularCarpets.length === 0}
            />
          </div>
        </section>
      )}

      {/* 6. Joynamozlar (2-column grid) */}
      {(loading || prayerMats.length > 0) && (
        <section>
          <SectionHeader title="Joynamozlar" href="/joynamozlar" />
          <div className="px-3">
            <CarpetList
              carpets={prayerMats.slice(0, 4)}
              loading={loading && prayerMats.length === 0}
            />
          </div>
        </section>
      )}

      {/* 7. Gilam turlari (2-column category grid) */}
      {categories.length > 0 && (
        <section>
          <SectionHeader title="Gilam turlari" href="/turlar" />
          <div className="grid grid-cols-2 gap-2.5 px-3">
            {categories.slice(0, 6).map((cat) => {
              const previewCarpet = categoryCarpets[cat.id];
              const thumbUrl = previewCarpet
                ? getImageUrl(getPrimaryCarpetImage(previewCarpet).primary) || FALLBACK_CATEGORY_IMAGE
                : FALLBACK_CATEGORY_IMAGE;

              return (
                <Link
                  key={cat.id}
                  href={`/carpets?categoryId=${cat.id}`}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm active:scale-[0.98]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                    <img
                      src={thumbUrl}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  </div>
                  <div className="absolute bottom-2.5 left-2.5 right-2.5">
                    <p className="font-serif text-sm font-bold leading-tight text-white line-clamp-1">
                      {cat.name}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. Oval gilamlar (2-column grid) */}
      {(loading || ovalCarpets.length > 0) && (
        <section>
          <SectionHeader title="Oval gilamlar" href="/ovalni-gilamlar" />
          <div className="px-3">
            <CarpetList
              carpets={ovalCarpets.slice(0, 4)}
              loading={loading && ovalCarpets.length === 0}
            />
          </div>
        </section>
      )}

      {/* 9. Metraj gilamlar (2-column grid) */}
      {(loading || rollCarpets.length > 0) && (
        <section>
          <SectionHeader title="Metraj gilamlar" href="/metraj-gilamlar" />
          <div className="px-3">
            <CarpetList
              carpets={rollCarpets.slice(0, 4)}
              loading={loading && rollCarpets.length === 0}
            />
          </div>
        </section>
      )}

      {/* 10. Biz haqimizda va aloqa */}
      <section className="px-3 pt-2">
        <div className="grid grid-cols-1 gap-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Biz haqimizda</p>
            <h3 className="mt-1 font-serif text-lg font-bold text-ink">
              YEC Market — Toshkentdagi premium gilamlar
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Klassik, zamonaviy, oval, joynamoz va metraj gilamlarning keng tanlovi hamda qulay yetkazib berish xizmati.
            </p>
            <Link
              href="/about"
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary"
            >
              Batafsil ma&apos;lumot <ArrowRight size={13} />
            </Link>
          </div>

          <div className="rounded-2xl bg-[#0f172a] p-4 text-white shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">Tezkor aloqa</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onCopyPhone('+998 95 222 10 10')}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white active:scale-95"
              >
                <Phone size={14} className="text-amber-300" />
                <span>+998 95 222 10 10</span>
                {copied === '+998 95 222 10 10' ? (
                  <Check size={13} className="text-emerald-400" />
                ) : (
                  <Copy size={13} className="text-slate-400" />
                )}
              </button>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white active:scale-95"
              >
                <MapPin size={13} /> Filiallar
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
