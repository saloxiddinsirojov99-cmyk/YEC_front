'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  ShieldCheck,
  Smartphone,
  Truck,
} from 'lucide-react';
import { api, formatPrice, getErrorMessage, getImageUrl } from '@/services/api';
import { clearCart, getCartItems } from '@/services/cart.service';
import { createOrder } from '@/services/order.service';
import {
  evaluatePaymentScenario,
  FREE_DELIVERY_THRESHOLD,
  loadCheckoutPaymentDraft,
  type CheckoutPaymentDraft,
} from '@/utils/checkout-payment';
import UniversalImage from '@/components/ui/UniversalImage';

type PaymentMethodKey = 'GOOGLE_PAY' | 'CLICK' | 'PAYME' | 'CASH';

interface PaymentProviderConfig {
  id: PaymentMethodKey;
  name: string;
  subtitle: string;
  badge: string;
  availableForPrepayment: boolean;
  availableForCashOption: boolean;
}

const PAYMENT_PROVIDERS: PaymentProviderConfig[] = [
  {
    id: 'GOOGLE_PAY',
    name: 'Google Pay',
    subtitle: 'Tezkor online to‘lov (Sinov / Demo)',
    badge: 'DEMO',
    availableForPrepayment: true,
    availableForCashOption: true,
  },
  {
    id: 'CLICK',
    name: 'Click',
    subtitle: 'Uzcard / Humo orqali to‘lov',
    badge: 'Tez kunda',
    availableForPrepayment: true,
    availableForCashOption: true,
  },
  {
    id: 'PAYME',
    name: 'Payme',
    subtitle: 'Payme ilovasi orqali to‘lov',
    badge: 'Tez kunda',
    availableForPrepayment: true,
    availableForCashOption: true,
  },
  {
    id: 'CASH',
    name: 'Yetkazilganda naqd pul',
    subtitle: "5 000 000 so'mdan boshlab mavjud",
    badge: 'Naqd',
    availableForPrepayment: false,
    availableForCashOption: true,
  },
];

export default function CheckoutPaymentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderId = searchParams ? searchParams.get('orderId') : null;

  const [draft, setDraft] = useState<CheckoutPaymentDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState<PaymentMethodKey>('GOOGLE_PAY');
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [submittingCash, setSubmittingCash] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;

    const init = async () => {
      setLoading(true);
      if (orderId) {
        try {
          const { data } = await api.get(`/orders/${orderId}`);
          if (!active) return;
          const totalVal = Number(data?.totalAmount ?? (Number(data?.paidAmount || 0) + Number(data?.remainingAmount || 0)));
          const mappedItems = Array.isArray(data?.items)
            ? data.items.map((it: any) => ({
                carpetId: it.carpetId || it.id,
                name: it.carpet?.name || it.name || 'Gilam',
                image: it.carpet?.images?.[0] || it.image,
                material: it.carpet?.material,
                size: it.carpet?.size,
                quantity: Number(it.quantity || 1),
                unitPrice: Number(it.price || 0),
                originalLineTotal: Number(it.price || 0) * Number(it.quantity || 1),
                finalLineTotal: Number(it.price || 0) * Number(it.quantity || 1),
              }))
            : [];

          setDraft({
            draftOrderNumber: data.id,
            createdAt: data.createdAt || new Date().toISOString(),
            customerName: data.customerName || 'Mijoz',
            phone: data.phone || '',
            phone2: data.phone2 || '',
            address: data.address || '',
            locationLat: Number(data.locationLat || 0),
            locationLng: Number(data.locationLng || 0),
            isInTashkent: true,
            comment: data.comment || '',
            items: mappedItems,
            originalTotal: totalVal,
            discountTotal: 0,
            finalTotal: totalVal,
            termsAccepted: true,
          });
          setLoading(false);
          return;
        } catch {
          // Fall back to local checkout draft or cart
        }
      }

      const savedDraft = loadCheckoutPaymentDraft();
      if (savedDraft) {
        if (active) setDraft(savedDraft);
        setLoading(false);
        return;
      }

      const cartItems = getCartItems();
      if (cartItems.length > 0 && active) {
        const computedTotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
        setDraft({
          draftOrderNumber: `YEC-${Date.now().toString().slice(-6)}`,
          createdAt: new Date().toISOString(),
          customerName: 'Mehmon',
          phone: '',
          phone2: '',
          address: '',
          locationLat: 0,
          locationLng: 0,
          isInTashkent: true,
          comment: '',
          items: cartItems.map((item) => ({
            carpetId: item.carpetId,
            name: item.name,
            image: item.image,
            material: item.material,
            size: item.size,
            quantity: item.quantity,
            unitPrice: item.price,
            originalLineTotal: item.price * item.quantity,
            finalLineTotal: item.price * item.quantity,
          })),
          originalTotal: computedTotal,
          discountTotal: 0,
          finalTotal: computedTotal,
          termsAccepted: false,
        });
      }
      if (active) setLoading(false);
    };

    void init();
    return () => {
      active = false;
    };
  }, [orderId]);

  const scenario = useMemo(
    () => evaluatePaymentScenario(draft?.finalTotal ?? 0),
    [draft?.finalTotal],
  );

  const visibleProviders = useMemo(
    () =>
      PAYMENT_PROVIDERS.filter((p) =>
        scenario.allowsCashOnDelivery ? p.availableForCashOption : p.availableForPrepayment,
      ),
    [scenario.allowsCashOnDelivery],
  );

  const handleGooglePayDemo = () => {
    setSubmitError('');
    setDemoNotice('Google Pay integratsiyasi hozircha sinov rejimida. Haqiqiy pul yechilmaydi.');
  };

  const handleProviderDemoAction = (provider: PaymentMethodKey) => {
    setSubmitError('');
    if (provider === 'GOOGLE_PAY') {
      handleGooglePayDemo();
      return;
    }
    if (provider === 'CLICK' || provider === 'PAYME') {
      setDemoNotice(
        `${provider === 'CLICK' ? 'Click' : 'Payme'} integratsiyasi hozircha sinov rejimida (buxgalteriya tasdig‘idan so‘ng ulanadi).`,
      );
    }
  };

  const handleCashOrderSubmit = async () => {
    if (!draft || !scenario.allowsCashOnDelivery) return;
    if (!draft.phone || !draft.address || !draft.locationLat || !draft.locationLng) {
      router.push('/checkout');
      return;
    }

    setSubmitError('');
    setSubmittingCash(true);
    try {
      const res = await createOrder({
        customerName: draft.customerName,
        phone: draft.phone,
        phone2: draft.phone2,
        address: draft.address,
        locationLat: draft.locationLat,
        locationLng: draft.locationLng,
        locationText: draft.address,
        paymentMethod: 'CASH',
        comment: draft.comment,
        promoCode: draft.promoCode,
        items: draft.items.map((item) => ({
          carpetId: item.carpetId,
          quantity: item.quantity,
        })),
        deliveryDateString: draft.deliveryDateString,
      });
      clearCart();
      router.push(res?.id ? `/orders/${res.id}` : '/orders');
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmittingCash(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-9 w-9 animate-spin text-primary" />
          <p className="text-sm font-medium text-ink/60">To‘lov sahifasi yuklanmoqda...</p>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="section-shell py-8 md:py-14">
        <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <AlertCircle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-3 font-serif text-2xl font-bold text-ink">Buyurtma ma&apos;lumotlari topilmadi</h1>
          <p className="mt-2 text-xs sm:text-sm text-ink/65">
            To&apos;lov sahifasiga o&apos;tish uchun avval savatdan buyurtmani rasmiylashtiring.
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link href="/checkout" className="btn-primary px-5 py-3 text-sm">
              Checkoutga o&apos;tish
            </Link>
            <Link href="/carpets" className="rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-ink hover:bg-slate-50">
              Katalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="section-shell py-4 md:py-10 space-y-4 md:space-y-6">
      {/* Top Demo Banner + Back Link */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/checkout"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-ink shadow-sm hover:bg-slate-50 active:scale-95"
        >
          <ArrowLeft size={15} />
          <span>Buyurtmaga qaytish</span>
        </Link>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800">
          <Info size={13} />
          DEMO / SINOV REJIMI — Haqiqiy to&apos;lov amalga oshirilmaydi
        </span>
      </div>

      {/* Main Responsive Grid */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-[1.15fr,0.85fr]">
        {/* Left Column: Payment Methods & Order Terms */}
        <div className="space-y-4">
          <div className="rounded-2xl md:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
                  To&apos;lov bosqichi
                </p>
                <h1 className="mt-0.5 font-serif text-xl sm:text-2xl font-bold text-ink">
                  To&apos;lov usulini tanlang
                </h1>
              </div>
              <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-ink">
                #{draft.draftOrderNumber}
              </span>
            </div>

            {/* 5M Scenario Status Card */}
            <div
              className={`mt-4 rounded-2xl border p-3.5 ${
                scenario.isFreeDelivery
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                  : 'border-sky-200 bg-sky-50/70 text-sky-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {scenario.isFreeDelivery ? (
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                ) : (
                  <Truck size={18} className="mt-0.5 shrink-0 text-sky-600" />
                )}
                <div className="text-xs leading-relaxed">
                  <p className="font-bold">
                    {scenario.isFreeDelivery
                      ? `Bepul yetkazib berish (${formatPrice(FREE_DELIVERY_THRESHOLD)}+)`
                      : `Yetkazib berishdan oldin online to‘lov (${formatPrice(FREE_DELIVERY_THRESHOLD)} dan kam)`}
                  </p>
                  <p className="mt-0.5 opacity-80">
                    {scenario.isFreeDelivery
                      ? "Buyurtmangiz 5 000 000 so'm yoki undan yuqori: hozir online to‘lashingiz yoki yetkazilganda naqd pul berishingiz mumkin."
                      : "Buyurtmangiz 5 000 000 so'mdan kam: yetkazib berish pullik va yetkazishdan oldin online to‘lov talab qilinadi."}
                  </p>
                </div>
              </div>
            </div>

            {/* Extensible Payment Providers List */}
            <div className="mt-4 space-y-2.5">
              {visibleProviders.map((provider) => {
                const isSelected = selectedProvider === provider.id;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => {
                      setSelectedProvider(provider.id);
                      setDemoNotice(null);
                      setSubmitError('');
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/15'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
                          provider.id === 'GOOGLE_PAY'
                            ? 'bg-slate-900 text-white'
                            : provider.id === 'CASH'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {provider.id === 'GOOGLE_PAY' ? (
                          'GPay'
                        ) : provider.id === 'CASH' ? (
                          <Banknote size={18} />
                        ) : (
                          <Smartphone size={18} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink">{provider.name}</p>
                        <p className="text-[11px] text-ink/60 truncate">{provider.subtitle}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        provider.id === 'CASH'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {provider.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Action Area for Selected Provider */}
            <div className="mt-5 space-y-3">
              {selectedProvider === 'GOOGLE_PAY' && (
                <button
                  type="button"
                  onClick={handleGooglePayDemo}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#111827] px-5 py-4 text-white shadow-lg transition hover:bg-black active:scale-[0.99]"
                >
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-black text-slate-900">
                    G
                  </span>
                  <span className="text-base font-bold tracking-tight">Google Pay</span>
                  <span className="rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Demo
                  </span>
                </button>
              )}

              {(selectedProvider === 'CLICK' || selectedProvider === 'PAYME') && (
                <button
                  type="button"
                  onClick={() => handleProviderDemoAction(selectedProvider)}
                  className="btn-primary w-full py-3.5 text-sm sm:text-base"
                >
                  {selectedProvider === 'CLICK' ? 'Click orqali davom etish (Demo)' : 'Payme orqali davom etish (Demo)'}
                </button>
              )}

              {selectedProvider === 'CASH' && scenario.allowsCashOnDelivery && (
                <button
                  type="button"
                  disabled={submittingCash}
                  onClick={() => void handleCashOrderSubmit()}
                  className="w-full rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm sm:text-base font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60"
                >
                  {submittingCash ? 'Buyurtma yuborilmoqda...' : 'Naqd to‘lov bilan buyurtmani tasdiqlash'}
                </button>
              )}

              {demoNotice && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs sm:text-sm font-semibold text-amber-900 flex items-start gap-2.5"
                >
                  <ShieldCheck size={18} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>{demoNotice}</span>
                </div>
              )}

              {submitError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-700">
                  {submitError}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Terms Card */}
          <div className="rounded-2xl md:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-sm">
            <button
              type="button"
              onClick={() => setShowTerms((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <p className="text-sm font-bold text-ink">Buyurtma va qaytarish shartlari (Demo)</p>
                <p className="text-[11px] text-ink/60">Yetkazib berish, bekor qilish va qaytarish tartibi</p>
              </div>
              {showTerms ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>

            {showTerms && (
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs leading-relaxed text-ink/75">
                <p>
                  • <strong>Bepul yetkazish chegarasi:</strong> {formatPrice(FREE_DELIVERY_THRESHOLD)} va undan yuqori buyurtmalar Toshkent shahri bo&apos;yicha bepul yetkaziladi.
                </p>
                <p>
                  • <strong>Bekor qilish va qaytarish (Demo matn):</strong> Buyurtma kuryerga chiqishidan oldin bekor qilinishi mumkin. Qaytarish holatida yetkazib berish xarajatlari kelishuv asosida hisoblanadi.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Order Breakdown */}
        <aside className="space-y-4">
          <div className="rounded-2xl md:rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Tafsilotlar</p>
                <h2 className="font-serif text-lg sm:text-xl font-bold text-ink">Mahsulotlar ro&apos;yxati</h2>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-ink">
                {draft.items.reduce((sum, i) => sum + i.quantity, 0)} ta
              </span>
            </div>

            <div className="mt-3.5 space-y-3 max-h-72 overflow-y-auto pr-1">
              {draft.items.map((item) => (
                <div key={item.carpetId} className="flex items-center gap-3">
                  <div className="h-12 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    <UniversalImage
                      src={(item.image && getImageUrl(item.image)) || '/logo.png'}
                      alt={item.name}
                      mode="frame"
                      fit="contain"
                      aspectRatio="1 / 1"
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-ink truncate">{item.name}</p>
                    <p className="text-[11px] text-ink/55 truncate">
                      {item.size || '-'} • {item.quantity} dona
                    </p>
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-ink whitespace-nowrap">
                    {formatPrice(item.finalLineTotal)}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-ink/70">
                <span>Mahsulotlar summasi:</span>
                <span className="font-semibold text-ink">{formatPrice(draft.originalTotal)}</span>
              </div>

              {draft.discountTotal > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Chegirma:</span>
                  <span className="font-bold">-{formatPrice(draft.discountTotal)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-ink/70">
                <span>Yetkazib berish:</span>
                <span className={`font-bold ${scenario.isFreeDelivery ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {scenario.deliveryLabel}
                </span>
              </div>

              <div className="flex items-end justify-between border-t border-slate-100 pt-3">
                <span className="text-sm font-bold text-ink">Yakuniy summa:</span>
                <span className="text-2xl font-black text-ink">
                  {formatPrice(draft.finalTotal)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
