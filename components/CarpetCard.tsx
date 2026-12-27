'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Carpet } from '@/types/carpet';
import { api, formatPrice } from '@/services/api';
import { ShoppingCart, Trash2 } from 'lucide-react';
import { formatCarpetSize, getPricePerM2 } from '@/utils/size';
import { clampDiscountPercent, getDiscountedPrice } from '@/utils/price';
import {
  addToCart,
  getCartItems,
  type CartChangeEventDetail,
} from '@/services/cart.service';
import { getToken, getUserFromToken, isAuthInitializing } from '@/services/auth.service';
import { canUseStorage, safeGet } from '@/utils/safeStorage';
import { isCarpetLiked, likeCarpet } from '@/services/like.service';
import {
  getOptimizedImageUrl,
  getOptimizedSrcSet,
  getPrimaryCarpetImage,
} from '@/utils/carpet-image';
import UniversalImage from '@/components/ui/UniversalImage';
import { buildAdminCarpetEditUrl } from '@/utils/admin-carpet-edit';
import ConfirmDeleteModal from '@/components/ConfirmDeleteModal';

type Props = {
  carpet: Carpet & { likes?: number }; // Fallback optional likes just in case
  priority?: boolean;
  /** Optional text shown instead of 0 for ROLL cards without a price. */
  priceFallback?: string;
  /** Hide the "Material" row when the value is empty. */
  hideEmptyMaterial?: boolean;
};

export default function CarpetCard({
  carpet,
  priority = false,
  priceFallback,
  hideEmptyMaterial = false,
}: Props) {
  const router = useRouter();
  const [showToast, setShowToast] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  
  const [isDeleted, setIsDeleted] = useState(false);
  
  // Use DB likes as initial source of truth
  const initialLikes = typeof carpet.likes === 'number' ? carpet.likes : 0;
  const [likeCount, setLikeCount] = useState(initialLikes);
  const [isLiked, setIsLiked] = useState(
    typeof carpet.isLiked === 'boolean' ? carpet.isLiked : false,
  );
  
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discountPercent = clampDiscountPercent(carpet.discountPercent);
  const rollM2Price = Number(
    (carpet as any).rollInventories?.find(
      (r: any) => Number(r.pricePerM2) > 0,
    )?.pricePerM2 ?? 0,
  );
  const baseRollPrice = Number(carpet.price) > 0 ? Number(carpet.price) : rollM2Price;
  const discountedPrice = getDiscountedPrice(baseRollPrice, discountPercent);
  // The list API does not always return `type` / `productType`, so the
  // presence of roll inventories is the third (and most reliable) signal that
  // a carpet is a metraj roll.
  const inventoryItems = (carpet as any).inventoryItems as any[] | undefined;
  const rollInventories = (carpet as any).rollInventories as any[] | undefined;
  const isRoll =
    carpet.type === 'ROLL' ||
    carpet.type === 'RETURN_ROLL' ||
    (carpet as any).productType === 'METRAJ' ||
    (rollInventories?.length ?? 0) > 0;
  const isPrayer = (carpet.category?.name ?? '').toLowerCase().includes('joynamoz');
  const rawSize = carpet.size || (carpet as any).inventoryItems?.[0]?.size;
  // Rolls store "ROLL" in `size`; never show that as a dimension badge.
  const resolvedSize = rawSize && /\d/.test(rawSize) ? rawSize : undefined;
  // One shared formatting standard: metres for READY, cm/m for METRAJ rolls.
  const displaySize = resolvedSize ? formatCarpetSize(resolvedSize, isRoll) : undefined;
  const pricePerM2 = !isRoll && !isPrayer && resolvedSize ? getPricePerM2(discountedPrice, resolvedSize) : null;
  // Rolls carry their remaining stock in `rollInventories`, ready carpets in
  // `inventoryItems`. Unknown stock is treated as available so a product is
  // never hidden wrongly.
  const rollRemainingCm = rollInventories?.reduce(
    (sum, roll) =>
      sum +
      Math.max(
        0,
        Number(roll.currentLengthCm ?? 0) - Number(roll.reservedLengthCm ?? 0),
      ),
    0,
  );
  const knownStock = isRoll
    ? rollRemainingCm !== undefined
      ? rollRemainingCm > 0
        ? 1
        : 0
      : typeof carpet.stock === 'number'
        ? carpet.stock
        : undefined
    : typeof carpet.stock === 'number'
      ? carpet.stock
      : inventoryItems
        ? inventoryItems.length
        : undefined;
  const resolvedStock = knownStock ?? 1;
  const imageCandidate = useMemo(
    () => getPrimaryCarpetImage(carpet),
    [carpet],
  );
  const adminEditUrl = useMemo(() => buildAdminCarpetEditUrl(carpet), [carpet]);
  const [imageSrc, setImageSrc] = useState(imageCandidate.primary);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [useOptimized, setUseOptimized] = useState(true);

  const optimizedSrc = useMemo(
    () => getOptimizedImageUrl(imageCandidate.primary, 480),
    [imageCandidate.primary],
  );
  const optimizedSrcSet = useMemo(
    () => getOptimizedSrcSet(imageCandidate.primary, [240, 360, 480, 640]),
    [imageCandidate.primary],
  );
  const displaySrc = useOptimized && optimizedSrc ? optimizedSrc : imageSrc;

  useEffect(() => {
    setImageSrc(imageCandidate.primary);
    setImageLoaded(false);
    setUseOptimized(true);
  }, [imageCandidate.primary]);
  
  const openDetail = () => {
    router.push(`/carpets/${carpet.id}`);
  };

  useEffect(() => {
    const syncAddedState = () => {
      const items = getCartItems();
      setIsAdded(items.some((item) => item.carpetId === carpet.id));
    };

    const handleCartChange = (event: Event) => {
      const detail = (event as CustomEvent<CartChangeEventDetail>).detail;

      if (detail?.action === 'clear') {
        setIsAdded(false);
        return;
      }

      if (detail?.carpetId && detail.carpetId !== carpet.id) {
        return;
      }

      syncAddedState();
    };

    syncAddedState();
    window.addEventListener('yec-cart-changed', handleCartChange);
    return () => window.removeEventListener('yec-cart-changed', handleCartChange);
  }, [carpet.id]);

  useEffect(() => {
    const syncLikeState = () => {
      if (!getToken()) {
        setIsLiked(false);
        return;
      }
      if (typeof carpet.isLiked === 'boolean') {
        setIsLiked(carpet.isLiked);
        return;
      }
      setIsLiked(isCarpetLiked(carpet.id));
    };

    syncLikeState();
    const handleLikeChange = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; liked?: boolean; count?: number }>).detail;
      if (!detail?.id || detail.id === carpet.id) {
        if (typeof detail?.liked === 'boolean') {
          setIsLiked(detail.liked);
        } else {
          syncLikeState();
        }
        if (typeof detail?.count === 'number') {
          setLikeCount(detail.count);
        }
      }
    };

    window.addEventListener('yec-like-changed', handleLikeChange);
    return () => window.removeEventListener('yec-like-changed', handleLikeChange);
  }, [carpet.id, carpet.isLiked]);

  useEffect(() => {
    const syncAdminState = () => {
      const userRole = getUserFromToken()?.role || (canUseStorage() ? safeGet('yec_user_role') : null);
      setIsAdmin(userRole === 'ADMIN' || userRole === 'SUPERADMIN');
    };

    syncAdminState();
    window.addEventListener('yec-auth-changed', syncAdminState);
    return () => window.removeEventListener('yec-auth-changed', syncAdminState);
  }, []);

  const handleAddToCart = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isAuthInitializing()) {
      return;
    }
    // Check in-memory token first, then fall back to persisted session flag
    const isLoggedIn = getToken() || (canUseStorage() && safeGet('yec_has_session') === 'true');
    if (!isLoggedIn) {
      router.push('/login');
      return;
    }
    if (resolvedStock <= 0 || isAdded) return;

    addToCart(
      {
        carpetId: carpet.id,
        name: carpet.name,
        price: discountedPrice,
        originalPrice: Number(carpet.price),
        productDiscountPercent: discountPercent,
        image: imageSrc,
        size: resolvedSize,
        material: carpet.material,
      },
      1,
    );

    setIsAdded(true);
    setShowToast(true);
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    toastTimer.current = setTimeout(() => setShowToast(false), 2000);
  };

  const handleLike = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    if (isAuthInitializing()) {
      return;
    }
    // Check in-memory token first, then fall back to persisted session flag
    const isLoggedIn = getToken() || (canUseStorage() && safeGet('yec_has_session') === 'true');
    if (!isLoggedIn) {
      router.push('/login');
      return;
    }
    
    // Optimistic UI updates
    const nextLikedState = !isLiked;
    setIsLiked(nextLikedState);
    setLikeCount((prev) => nextLikedState ? prev + 1 : Math.max(0, prev - 1));

    // Send to backend
    const result = await likeCarpet(carpet.id);
    
    // In case of any desync or rollback, we can trust the result here
    setIsLiked(result.liked);
    if (typeof result.count === 'number') {
      setLikeCount(result.count);
    }
  };

  const handleDelete = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDeleteModalOpen(true);
  };

  const executeDelete = async () => {
    try {
      await api.delete(`/carpets/${carpet.id}`);
      setIsDeleteModalOpen(false);
      setIsDeleted(true);
    } catch (err: any) {
      console.error('Delete error:', err);
      alert(`Xatolik yuz berdi: ${err.response?.data?.message || err.message}`);
    }
  };

  if (isDeleted) {
    return null;
  }

  return (
    <article
      className="classic-carpet-card relative overflow-hidden group cursor-pointer min-w-0 flex flex-col h-full bg-white"
      onClick={openDetail}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openDetail();
        }
      }}
      role="link"
      tabIndex={0}
    >
      {showToast ? (
        <div className="fixed top-20 right-4 z-50 rounded-xl border border-emerald-100 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-700 shadow-xl fade-up">
          Buyurtmangiz savatingizga qo&apos;shildi
        </div>
      ) : null}
      <div className="relative overflow-hidden bg-slate-100">
        {!imageLoaded && (
          <div className="absolute inset-0 z-[1] animate-pulse bg-slate-200/70" aria-hidden="true" />
        )}
        <UniversalImage
          src={displaySrc}
          srcSet={useOptimized ? optimizedSrcSet : undefined}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
          alt={carpet.name}
          mode="frame"
          aspectRatio="2 / 3"
          priority={priority}
          className="bg-slate-50"
          imgClassName="transition-transform duration-500 ease-premium-in-out group-hover:scale-105"
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageLoaded(true)}
        />
        <div className="absolute inset-0 hidden bg-gradient-to-t from-black/60 via-transparent to-transparent sm:block" />

        {isAdmin ? (
          <button
            onClick={handleDelete}
            className="absolute left-3 top-12 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-red-600/90 text-white shadow-lg backdrop-blur-sm transition-all duration-200 hover:bg-red-600 hover:scale-110 active:scale-95 sm:left-4 sm:top-14"
            title="O'chirish"
          >
            <Trash2 size={16} />
          </button>
        ) : null}

        {discountPercent > 0 ? (
          <span className="absolute right-2 top-2 z-10 rounded-full bg-red-600 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-white shadow-md sm:right-4 sm:top-4 sm:px-2.5 sm:text-[10px] sm:tracking-widest">
            -{discountPercent}%
          </span>
        ) : null}

        <button
          type="button"
          onClick={handleLike}
          className={`absolute left-2 top-2 z-10 inline-flex h-7 min-w-7 items-center justify-center gap-1 rounded-full border px-2 text-[10px] font-bold tracking-wide shadow-md backdrop-blur-sm transition-colors duration-300 sm:left-4 sm:top-4 sm:h-auto sm:min-w-0 sm:gap-2 sm:px-3 sm:py-1.5 sm:tracking-widest ${
            isLiked
              ? 'border-primary bg-primary text-white'
              : 'border-white/10 bg-black/40 text-white backdrop-blur-md hover:bg-white hover:text-background'
          }`}
          aria-label="Like"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill={isLiked ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
          </svg>
          <span className="tabular-nums font-black">{likeCount}</span>
        </button>
        
        {/* Stock Badge */}
        {resolvedStock <= 0 ? (
          <div
            className={`absolute right-2 z-10 rounded-full bg-slate-900/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-white shadow-md backdrop-blur-md sm:right-3 sm:px-3 sm:py-1.5 sm:text-[10px] sm:tracking-widest ${
              discountPercent > 0 ? 'top-9 sm:top-16' : 'top-2 sm:top-4'
            }`}
          >
            Sotilgan
          </div>
        ) : !isRoll && !isPrayer && resolvedStock === 1 ? (
          <div
            className={`absolute right-2 z-10 flex animate-pulse items-center gap-1 rounded-full bg-orange-500 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-white shadow-md sm:right-3 sm:px-2.5 sm:py-1.5 sm:text-[10px] sm:tracking-widest ${
              discountPercent > 0 ? 'top-9 sm:top-16' : 'top-2 sm:top-4'
            }`}
          >
            <span>Faqat 1 ta!</span>
          </div>
        ) : null}

        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-10 hidden sm:bottom-4 sm:left-4 sm:right-4 sm:block">
          <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/75 line-clamp-1 mb-0.5 sm:text-[10px] sm:tracking-[0.2em] sm:mb-1">
            {carpet.category?.name || 'YEC MARKET'}
          </p>
          <h3 className="line-clamp-2 font-serif text-base font-bold leading-snug text-white transition-colors duration-500 sm:line-clamp-1 sm:text-3xl">
            {carpet.name}
          </h3>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-8">
        <div className="sm:hidden">
          <p className="line-clamp-1 text-[9px] font-semibold uppercase tracking-wide text-ink/40">
            {carpet.category?.name || 'YEC MARKET'}
          </p>
          <h3 className="mt-0.5 line-clamp-2 break-words text-[13px] font-semibold leading-snug text-ink">
            {carpet.name}
          </h3>
        </div>
        {displaySize ? (
          <div className="mt-1.5 sm:mb-4 sm:mt-0">
            <div className="inline-flex max-w-full items-center gap-1 rounded-md border border-primary/20 bg-primary/5 px-1.5 py-0.5 text-[10px] font-semibold text-primary shadow-sm sm:gap-1.5 sm:rounded-lg sm:px-3 sm:py-1.5 sm:text-xs sm:font-bold sm:uppercase sm:tracking-widest">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 sm:h-[14px] sm:w-[14px]">
                <path d="M4 9h16M4 15h16M2 4h20v16H2z"/>
              </svg>
              <span className="truncate">{displaySize}</span>
            </div>
          </div>
        ) : null}
        <div className="mt-auto flex flex-col gap-2 sm:gap-4">
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0 flex-1">
              {isRoll && priceFallback && discountedPrice <= 0 ? (
                <p className="whitespace-nowrap text-[14px] font-bold leading-tight tracking-tight text-ink/70 sm:text-2xl">
                  {priceFallback}
                </p>
              ) : resolvedStock <= 0 ? (
                <p className="text-sm font-bold tracking-tight text-ink/20 line-through sm:text-2xl">
                  {formatPrice(carpet.price)}{isRoll ? ' / m²' : ''}
                </p>
              ) : (
                <div className="max-w-full space-y-0.5 sm:space-y-1">
                  {!isRoll && resolvedStock > 0 && !isPrayer && pricePerM2 ? (
                    <p className="mb-0.5 whitespace-nowrap text-[9px] font-bold uppercase tracking-[0.04em] text-primary sm:mb-1 sm:text-xs sm:tracking-[0.14em]">
                      {formatPrice(Math.round(pricePerM2))}/m²
                    </p>
                  ) : null}
                  {discountPercent > 0 && discountedPrice > 0 ? (
                    <p className="max-w-full truncate whitespace-nowrap text-[10px] font-bold text-ink/30 line-through decoration-red-500 sm:text-sm lg:text-base">
                      {formatPrice(baseRollPrice)}{isRoll ? ' / m²' : ''}
                    </p>
                  ) : null}
                  <p className="whitespace-nowrap text-[14px] font-black leading-tight tracking-tight tabular-nums text-ink sm:text-3xl lg:text-[2.15rem]">
                    {formatPrice(discountedPrice)}{isRoll ? <span className="text-[11px] sm:text-base font-bold text-ink/60 lowercase"> / m²</span> : ''}
                  </p>
                </div>
              )}
            </div>
          </div>

          {(!hideEmptyMaterial || (carpet.material ?? '').trim().length > 0) && (
            <div className={`${isPrayer ? 'block' : 'hidden'} sm:block space-y-1`}>
              <p className="text-[10px] font-semibold tracking-wider uppercase text-ink/50 sm:text-xs sm:tracking-widest sm:text-ink/40 line-clamp-1">
                Material: {carpet.material}
              </p>
            </div>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:mt-5 sm:gap-3">
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                openDetail();
              }}
              className={`btn-premium ${isRoll ? 'inline-flex' : 'hidden'} min-w-0 flex-1 !px-1.5 !py-2 text-[10px] font-black uppercase tracking-wider sm:inline-flex sm:min-w-[100px] sm:!px-2 sm:!py-2.5 sm:text-[10px]`}
            >
              Batafsil
            </button>
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={resolvedStock <= 0 || isAdded}
              className={`${isRoll ? 'hidden sm:flex' : 'flex'} h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-all sm:h-auto sm:min-w-[100px] sm:gap-0 sm:rounded-xl sm:px-2 sm:py-2.5 sm:text-[10px] sm:font-black sm:uppercase sm:tracking-wider ${
                resolvedStock <= 0
                  ? 'cursor-not-allowed bg-slate-100 text-ink/30'
                  : isAdded
                    ? 'cursor-not-allowed bg-emerald-100 text-emerald-700'
                    : 'bg-emerald-500 text-white hover:bg-emerald-600'
              }`}
            >
              {resolvedStock <= 0 ? (
                <>
                  <span className="sm:hidden">Mavjud emas</span>
                  <span className="hidden sm:inline">Yo&apos;q</span>
                </>
              ) : isAdded ? (
                'Savatda'
              ) : (
                <>
                  <ShoppingCart size={13} className="shrink-0 sm:hidden" />
                  <span className="truncate">Savatga</span>
                </>
              )}
            </button>
            {isAdmin ? (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  router.push(adminEditUrl);
                }}
                className="flex min-w-full items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-2 py-2 text-[10px] font-black uppercase tracking-wider text-amber-700 transition-all hover:bg-amber-500 hover:text-white sm:py-2.5 sm:text-[10px]"
              >
                Tahrirlash
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {isDeleteModalOpen ? (
        <ConfirmDeleteModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={executeDelete}
          carpetName={carpet.name || ''}
          carpetCode={carpet.uniqueCode || ''}
        />
      ) : null}
    </article>
  );
}
