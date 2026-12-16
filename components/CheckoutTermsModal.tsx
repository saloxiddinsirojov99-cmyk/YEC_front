'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, FileText, ShieldAlert, Truck, RotateCcw, XCircle, Banknote, CreditCard } from 'lucide-react';
import Portal from '@/components/Portal';
import { formatPrice } from '@/services/api';
import { evaluatePaymentScenario, FREE_DELIVERY_THRESHOLD } from '@/utils/checkout-payment';

interface CheckoutTermsModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalAmount: number;
  isTashkent: boolean;
  loading?: boolean;
  onProceedOnline: () => void;
  onProceedCash?: () => void;
}

export default function CheckoutTermsModal({
  isOpen,
  onClose,
  totalAmount,
  isTashkent,
  loading = false,
  onProceedOnline,
  onProceedCash,
}: CheckoutTermsModalProps) {
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAccepted(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const evaluation = evaluatePaymentScenario(totalAmount);

  return (
    <Portal>
      <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-sm">
        <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white shadow-2xl">
          {/* Top Accent */}
          <div className="h-2 w-full bg-gradient-to-r from-amber-400 via-sky-500 to-emerald-500" />

          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <FileText size={20} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-serif text-lg sm:text-xl font-bold text-ink">
                    Buyurtma va yetkazib berish shartlari
                  </h3>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    Demo matn
                  </span>
                </div>
                <p className="text-xs text-ink/60 mt-0.5">
                  Davom etish uchun shartlar bilan tanishib, roziligingizni tasdiqlang.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Yopish"
            >
              <XCircle size={22} />
            </button>
          </div>

          {/* Scrollable Terms Body */}
          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-3 text-xs sm:text-sm text-ink/80">
            {/* Order Summary Banner */}
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  Jami buyurtma summasi
                </p>
                <p className="text-lg sm:text-xl font-black text-ink">
                  {formatPrice(evaluation.totalAmount)}
                </p>
              </div>
              <div className="text-right">
                <span
                  className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold ${
                    evaluation.isFreeDelivery
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {evaluation.isFreeDelivery
                    ? "Bepul yetkazib berish (5M+)"
                    : "5 000 000 so'mdan kam"}
                </span>
                <p className="mt-1 text-[11px] font-medium text-ink/65">
                  {evaluation.paymentRequirementLabel}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-[11px] text-amber-900">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <p>
                Eslatma: Quyidagi qoidalar hozircha <strong>namuna (demo) matn</strong> bo&apos;lib, yakuniy huquqiy va buxgalteriya tasdig&apos;idan so&apos;ng tahrirlanishi mumkin.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="flex items-center gap-2 font-bold text-ink text-xs sm:text-sm">
                  <Truck size={15} className="text-sky-600" />
                  1. Yetkazib berish va bepul yetkazish chegarasi
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink/70">
                  {formatPrice(FREE_DELIVERY_THRESHOLD)} va undan yuqori buyurtmalarda Toshkent shahri bo&apos;yicha yetkazib berish <strong>bepul</strong>.{' '}
                  {formatPrice(FREE_DELIVERY_THRESHOLD)} dan kam buyurtmalarda yoki Toshkentdan tashqari hududlarda yetkazib berish pullik bo&apos;lib, aniq narx operator/administrator tomonidan kelishiladi.
                  {!isTashkent ? " (Sizning manzilingiz Toshkentdan tashqarida belgilangan.)" : ''}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="flex items-center gap-2 font-bold text-ink text-xs sm:text-sm">
                  <CreditCard size={15} className="text-emerald-600" />
                  2. To&apos;lov tartibi
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink/70">
                  {evaluation.requiresOnlinePrepayment
                    ? `Buyurtma summasi ${formatPrice(FREE_DELIVERY_THRESHOLD)} dan kam bo'lgani sababli yetkazib berishdan oldin online to'lov talab qilinadi (hozircha demo/sinov rejimi).`
                    : `Buyurtma summasi ${formatPrice(FREE_DELIVERY_THRESHOLD)} yoki undan yuqori bo'lgani uchun online to'lash (demo) yoki yetkazilganda naqd pul bilan to'lash mumkin.`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="flex items-center gap-2 font-bold text-ink text-xs sm:text-sm">
                  <XCircle size={15} className="text-rose-500" />
                  3. Bekor qilish tartibi (Demo matn)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink/70">
                  Buyurtma kuryerga topshirilishidan oldin operator bilan bog&apos;lanib bekor qilinishi mumkin. Kuryer yo&apos;lga chiqqanidan so&apos;ng bekor qilinganda yetkazib berish xarajatlari inobatga olinishi mumkin.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="flex items-center gap-2 font-bold text-ink text-xs sm:text-sm">
                  <RotateCcw size={15} className="text-amber-600" />
                  4. Qaytarish va yetkazib berish xarajatlari (Demo matn)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink/70">
                  Mahsulot foydalanilmagan, asl holati va yorlig&apos;i saqlangan bo&apos;lsa, kelishilgan muddatda qaytarish ko&apos;rib chiqiladi. Sababsiz qaytarish holatlarida yetkazib berish va qaytarib olib ketish xarajatlari mijoz hisobidan ushlab qolinishi mumkin.
                </p>
              </div>
            </div>

            {/* Mandatory Consent Checkbox */}
            <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-primary/30 bg-primary/5 p-3.5 transition hover:border-primary/60">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 !rounded-md !p-0 accent-primary"
              />
              <span className="text-xs sm:text-sm font-semibold text-ink leading-snug">
                Yuqoridagi yetkazib berish, bekor qilish va qaytarish shartlari bilan tanishdim hamda roziman.
              </span>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="border-t border-slate-100 bg-slate-50/90 px-4 py-3.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:px-6 space-y-2">
            {evaluation.requiresOnlinePrepayment ? (
              <button
                type="button"
                disabled={!accepted || loading}
                onClick={onProceedOnline}
                className="btn-primary w-full py-3.5 text-sm sm:text-base shadow-lg shadow-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "O'tilmoqda..." : "Roziman — Online to'lov sahifasiga o'tish"}
              </button>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!accepted || loading}
                  onClick={onProceedOnline}
                  className="btn-primary inline-flex items-center justify-center gap-2 py-3.5 text-xs sm:text-sm shadow-lg shadow-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 size={16} />
                  Hozir online to&apos;lash (Demo)
                </button>
                {onProceedCash && (
                  <button
                    type="button"
                    disabled={!accepted || loading}
                    onClick={onProceedCash}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Banknote size={16} />
                    {loading ? 'Yuborilmoqda...' : 'Yetkazilganda naqd to‘lash'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
