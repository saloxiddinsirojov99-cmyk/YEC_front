'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Circle, Filter, Search, Sparkles, SlidersHorizontal, ArrowUpDown } from 'lucide-react';
import CarpetList from '@/components/CarpetList';
import FilterPanel, { type CarpetFiltersState } from '@/components/FilterPanel';
import Pagination from '@/components/Pagination';
import { getCarpets, getCategories } from '@/services/carpet.service';
import { getErrorMessage } from '@/services/api';
import type { Carpet, Category, UniversalSearchMeta } from '@/types/carpet';
import { SectionReveal } from '@/components/ui/animation-wrapper';

import { isSizeComplete } from '@/utils/size';

const isPrayerMatCategory = (name?: string) =>
  (name ?? '').toLowerCase().includes('joynamoz');
const isOvalCategory = (name?: string) =>
  (name ?? '').toLowerCase().includes('oval');

// Keep dots, commas, × and * because size queries like "2.33x3", "2,5x3,5",
// "2 × 3" must reach the backend untouched; only strip unsafe characters.
const sanitizeNameSearch = (value: string) =>
  value.replace(/[^\p{L}\p{N}\s.,×*\-]+/gu, '');

const DESKTOP_LIMIT = 32;
const MOBILE_LIMIT = 10;
const MOBILE_MEDIA_QUERY = '(max-width: 767px)';

function CarpetsContent() {
  const searchParams = useSearchParams();
  const getParam = (key: string) => searchParams?.get(key) || '';

  // Get initial values from URL search params
  const initialCatId = getParam('categoryId');
  const initialMaterials = searchParams ? searchParams.getAll('materials') : [];
  const initialMaterialStr = initialMaterials.join(',');

  const priceParam = getParam('price');
  let initialMinPrice = '';
  let initialMaxPrice = '';
  if (priceParam && priceParam.includes('-')) {
    const [min, max] = priceParam.split('-');
    initialMinPrice = min || '';
    initialMaxPrice = max || '';
  }

  const nameParam = getParam('name') || getParam('search') || getParam('q');
  const initialSearch = nameParam.toLowerCase() === 'eron' ? 'Eron' : nameParam;
  const sanitizedSearch = sanitizeNameSearch(initialSearch);

  const rawKind = getParam('kind');
  const initialKind: CarpetFiltersState['kind'] =
    rawKind === 'oval' ? 'oval' : rawKind === 'prayer' ? 'prayer' : 'carpet';

  const initialFilters: CarpetFiltersState = {
    kind: initialKind,
    search: sanitizedSearch,
    categoryId: initialCatId,
    minPrice: initialMinPrice,
    maxPrice: initialMaxPrice,
    size: getParam('size'),
    material: initialMaterialStr,
    sortBy: getParam('sortBy') || 'standard',
  };

  const [filters, setFilters] = useState<CarpetFiltersState>(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState<CarpetFiltersState>(initialFilters);
  const [carpets, setCarpets] = useState<Carpet[]>([]);
  const [searchMeta, setSearchMeta] = useState<UniversalSearchMeta | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(DESKTOP_LIMIT);
  const [limitReady, setLimitReady] = useState(false);
  const suppressAutoSearchRef = useRef(true);

  const visibleCategories = useMemo(() => {
    if (filters.kind === 'oval') {
      return categories.filter((category) => isOvalCategory(category.name));
    }
    if (filters.kind === 'prayer') {
      return categories.filter((category) => isPrayerMatCategory(category.name));
    }
    if (filters.kind === 'carpet') {
      return categories.filter(
        (category) =>
          !isPrayerMatCategory(category.name) && !isOvalCategory(category.name),
      );
    }
    return categories;
  }, [categories, filters.kind]);

  // Synchronize filter state into the URL query parameters
  const syncUrlParams = (state: CarpetFiltersState) => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();

    if (state.kind) params.set('kind', state.kind);
    if (state.search) params.set('name', state.search);
    if (state.categoryId) params.set('categoryId', state.categoryId);
    if (state.size && isSizeComplete(state.size)) params.set('size', state.size);
    if (state.sortBy && state.sortBy !== 'standard') params.set('sortBy', state.sortBy);

    if (state.material) {
      const mats = state.material.split(',').filter(Boolean);
      mats.forEach((m) => params.append('materials', m));
    }

    if (state.minPrice || state.maxPrice) {
      params.set('price', `${state.minPrice || ''}-${state.maxPrice || ''}`);
    }

    const newUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.pushState(null, '', newUrl);
  };

  const loadCarpets = async (state: CarpetFiltersState, targetPage: number, append = false) => {
    try {
      append ? setLoadingMore(true) : setLoading(true);
      setError('');
      syncUrlParams(state);

      const res = await getCarpets({
        page: targetPage,
        limit,
        search: state.search || undefined,
        categoryId: state.categoryId || undefined,
        minPrice: state.minPrice ? Number(state.minPrice) : undefined,
        maxPrice: state.maxPrice ? Number(state.maxPrice) : undefined,
        size: (state.size && isSizeComplete(state.size)) ? state.size : undefined,
        material: state.material || undefined,
        kind: state.kind,
        sortBy: state.sortBy === 'standard' ? undefined : state.sortBy,
      });
      const nextItems = res.items ?? [];
      setCarpets((prev) => (append ? [...prev, ...nextItems] : nextItems));
      setTotal(res.meta?.total ?? nextItems.length);
      if (!append) setSearchMeta(res.search ?? null);
      setPage(targetPage);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      append ? setLoadingMore(false) : setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      setLimitReady(true);
      return;
    }
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    const apply = () => setLimit(mq.matches ? MOBILE_LIMIT : DESKTOP_LIMIT);
    apply();
    setLimitReady(true);
    const onChange = () => apply();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!limitReady) return;

    const init = async () => {
      try {
        setLoading(true);
        const categoryRes = await getCategories();
        setCategories(categoryRes);

        const nextFilters: CarpetFiltersState = {
          kind: initialKind,
          search: sanitizedSearch,
          categoryId: initialCatId,
          minPrice: initialMinPrice,
          maxPrice: initialMaxPrice,
          size: getParam('size'),
          material: initialMaterialStr,
          sortBy: getParam('sortBy') || 'standard',
        };

        setFilters(nextFilters);
        setAppliedFilters(nextFilters);

        await loadCarpets(nextFilters, 1);

        window.setTimeout(() => {
          suppressAutoSearchRef.current = false;
        }, 100);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };

    void init();
  }, [initialCatId, limit, limitReady, initialKind, sanitizedSearch, initialMaterialStr, initialMinPrice, initialMaxPrice]);

  useEffect(() => {
    if (!limitReady || suppressAutoSearchRef.current) return;
    const timer = window.setTimeout(() => {
      setAppliedFilters(filters);
      void loadCarpets(filters, 1, false);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [filters, limitReady]);



  const heroTheme = useMemo(() => {
    if (filters.kind === 'oval') return { bg: 'from-fuchsia-600 to-purple-800', accent: 'text-fuchsia-200' };
    if (filters.kind === 'prayer') return { bg: 'from-emerald-600 to-teal-800', accent: 'text-emerald-200' };
    return { bg: 'from-sky-600 to-blue-800', accent: 'text-sky-200' };
  }, [filters.kind]);

  // Size searches arrive already ordered by the backend:
  // ready carpets first, then 2 m rolls, then 3 m rolls. Split the current
  // page into consecutive sections so each group gets its own heading.
  const groupSections = useMemo(() => {
    if (loading || !searchMeta || searchMeta.mode !== 'DIMENSION' || carpets.length === 0) {
      return null;
    }
    const metaByKey = new Map(searchMeta.groups.map((group) => [group.key, group]));
    const sections: {
      key: string;
      label: string;
      hint: string;
      total: number;
      items: Carpet[];
    }[] = [];

    for (const carpet of carpets) {
      const groupKey = carpet.searchGroup?.key ?? 'OTHER';
      const last = sections[sections.length - 1];
      if (last && last.key === groupKey) {
        last.items.push(carpet);
        continue;
      }
      const meta = carpet.searchGroup ? metaByKey.get(carpet.searchGroup.key) : undefined;
      sections.push({
        key: groupKey,
        label: carpet.searchGroup?.label || meta?.label || 'Natijalar',
        hint: carpet.searchGroup?.hint || meta?.hint || '',
        total: meta?.total ?? 0,
        items: [carpet],
      });
    }
    return sections;
  }, [carpets, loading, searchMeta]);

  const suggestion = searchMeta?.suggestion ?? null;

  return (
    <div className="space-y-10">
      {/* Dynamic Thematic Hero */}
      <section className={`relative overflow-hidden bg-gradient-to-br ${heroTheme.bg} py-16 md:py-24`}>
        <div className="pointer-events-none absolute inset-0 opacity-20">
           <div className="absolute top-0 left-0 h-full w-full bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.2),transparent_70%)]" />
           <div className="absolute top-[10%] right-[10%] animate-pulse">
              <Sparkles className="h-12 w-12 text-white" />
           </div>
        </div>

        <div className="section-shell relative z-10">
          <SectionReveal animation="slide-right" className="space-y-8">
            <div className={`inline-flex items-center gap-3 rounded-full border border-white/20 bg-black/10 px-6 py-2 text-xs font-black uppercase tracking-[0.3em] ${heroTheme.accent} backdrop-blur-xl`}>
               <Search className="h-4 w-4" />
               Aqlli qidiruv tizimi
            </div>
            
            <h1 className="font-serif text-5xl font-bold text-white md:text-7xl lg:text-8xl">
              {filters.kind === 'oval' ? 'Oval Gilamlar' : filters.kind === 'prayer' ? 'Joynamozlar' : 'Gilamlar'}
            </h1>
            
            <p className="max-w-2xl text-lg text-white/80 md:text-xl">
              Uyingiz uchun eng mos dizaynni toping. Bizning keng qamrovli 
              katalogimizda har qanday ta'bga mos mahsulot mavjud.
            </p>

            <div className="flex flex-wrap gap-4">
               <div className="flex h-16 items-center gap-4 rounded-3xl bg-white/10 px-8 border border-white/20 backdrop-blur-md">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-blue-600">
                     <SlidersHorizontal className="h-4 w-4" />
                  </div>
                  <span className="text-xl font-bold text-white">{loading ? '...' : total} ta mahsulot</span>
               </div>
            </div>
          </SectionReveal>
        </div>
      </section>

      <div className="section-shell -mt-12 relative z-20 space-y-12">
        <SectionReveal animation="fade-up">
           <div className="rounded-[2.5rem] bg-white p-6 shadow-[0_32px_64px_rgba(0,0,0,0.08)] md:p-10 border border-slate-100">
              <FilterPanel
                categories={visibleCategories}
                filters={filters}
                onChange={setFilters}
                onReset={() => {
                  const emptyFilters: CarpetFiltersState = {
                    kind: initialKind,
                    search: '',
                    categoryId: '',
                    minPrice: '',
                    maxPrice: '',
                    size: '',
                    material: '',
                    sortBy: 'standard',
                  };
                  setFilters(emptyFilters);
                  setAppliedFilters(emptyFilters);
                  syncUrlParams(emptyFilters);
                  void loadCarpets(emptyFilters, 1, false);
                }}
              />
           </div>
        </SectionReveal>

        <div className="space-y-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-6 gap-3">
               <h2 className="font-serif text-2xl font-bold text-slate-800">
                 {filters.search ? `'${filters.search}' qidiruv natijalari` : 'Barcha premium mahsulotlar'}
               </h2>
               {!loading && (
                 <span className="rounded-full bg-slate-100 px-4 py-1.5 text-sm font-bold text-slate-500 whitespace-nowrap">
                   {total} ta gilam
                 </span>
               )}
            </div>

           {searchMeta?.correctedQuery && !loading && (
             <div className="rounded-2xl border border-sky-100 bg-sky-50/70 px-4 py-3 text-sm text-sky-900">
               <span className="font-bold">&quot;{searchMeta.query}&quot;</span> bo&apos;yicha natija topilmadi. Balki siz{' '}
               <span className="font-bold">&quot;{searchMeta.correctedQuery}&quot;</span> ni nazarda tutgansiz?
             </div>
           )}

           {suggestion && !loading && (
             <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/70 p-5 shadow-sm md:p-6">
               <div className="flex items-start gap-3">
                 <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                   <Sparkles className="h-5 w-5" />
                 </span>
                 <div className="min-w-0 space-y-1">
                   <p className="text-base font-bold text-amber-950 md:text-lg">{suggestion.title}</p>
                   <p className="text-sm text-amber-800 md:text-[15px]">{suggestion.message}</p>
                 </div>
               </div>

               {suggestion.options.length > 0 && (
                 <div className="mt-4 grid gap-3 sm:grid-cols-2">
                   {suggestion.options.map((option, index) =>
                     option.href ? (
                       <a
                         key={`${option.kind}-${index}`}
                         href={option.href}
                         className="group flex items-start justify-between gap-3 rounded-2xl border border-amber-200/80 bg-white/90 p-4 transition hover:border-amber-400 hover:shadow-md"
                       >
                         <span className="min-w-0 space-y-1">
                           <span className="block text-sm font-bold text-slate-900">{option.label}</span>
                           <span className="block text-xs leading-relaxed text-slate-600 sm:text-sm">{option.message}</span>
                         </span>
                         <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 transition group-hover:translate-x-0.5" />
                       </a>
                     ) : (
                       <div
                         key={`${option.kind}-${index}`}
                         className="rounded-2xl border border-amber-200/70 bg-white/70 p-4"
                       >
                         <span className="block text-sm font-bold text-slate-900">{option.label}</span>
                         <span className="mt-1 block text-xs leading-relaxed text-slate-600 sm:text-sm">{option.message}</span>
                       </div>
                     ),
                   )}
                 </div>
               )}
             </div>
           )}

           {groupSections ? (
             <div className="space-y-10">
               {groupSections.map((section) => (
                 <div key={section.key} className="space-y-5">
                   <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-5 py-4">
                     <div className="min-w-0">
                       <h3 className="font-serif text-lg font-bold text-slate-800 md:text-xl">{section.label}</h3>
                       {section.hint && <p className="mt-0.5 text-sm text-slate-500">{section.hint}</p>}
                     </div>
                     {section.total > 0 && (
                       <span className="rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-slate-500 shadow-sm">
                         {section.total} ta mahsulot
                       </span>
                     )}
                   </div>
                   <CarpetList carpets={section.items} loading={false} emptyText="Afsuski, ushbu filtrlar bo'yicha mahsulot topilmadi." />
                 </div>
               ))}
             </div>
           ) : (
             <CarpetList carpets={carpets} loading={loading} emptyText="Afsuski, ushbu filtrlar bo'yicha mahsulot topilmadi." />
           )}

           <div className="flex justify-center pt-10">
              <Pagination
                page={page}
                limit={limit}
                total={total}
                loading={loadingMore}
                onPageChange={(newPage) => void loadCarpets(appliedFilters, newPage, false)}
              />
           </div>
        </div>
      </div>
    </div>
  );
}

export default function CarpetsPage() {
  return (
    <Suspense fallback={
      <div className="section-shell flex h-96 items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    }>
      <CarpetsContent />
    </Suspense>
  );
}
