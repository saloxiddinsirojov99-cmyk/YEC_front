import { ArrowLeftRight, ShieldCheck, Truck } from 'lucide-react';

const BENEFITS = [
  {
    icon: Truck,
    title: 'Tezkor yetkazib berish',
    description: "Toshkent shahrida 1 kunda bepul yetkaziladi",
    tone: 'text-emerald-600',
    chip: 'bg-emerald-50',
    titleTone: 'text-emerald-800',
  },
  {
    icon: ShieldCheck,
    title: 'Sifat kafolati',
    description: 'Biz faqat eng sifatli gilam va materiallarni taklif qilamiz',
    tone: 'text-primary',
    chip: 'bg-amber-50',
    titleTone: 'text-ink',
  },
  {
    icon: ArrowLeftRight,
    title: 'Qaytarish va almashtirish',
    description: "Mahsulotda nuqson bo'lsa, 3 kunda bepul almashtiriladi",
    tone: 'text-amber-600',
    chip: 'bg-amber-50',
    titleTone: 'text-amber-800',
  },
];

export default function ProductBenefits() {
  return (
    <div className="w-full rounded-2xl border border-gray-100 bg-gray-50/80 p-4 text-xs text-ink/70">
      <div className="divide-y divide-gray-100">
        {BENEFITS.map((benefit, index) => {
          const Icon = benefit.icon;
          return (
            <div
              key={benefit.title}
              className={`flex items-start gap-3 py-3 ${index === 0 ? 'pt-0' : ''} ${index === BENEFITS.length - 1 ? 'pb-0' : ''}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${benefit.chip} ${benefit.tone}`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className={`text-xs font-bold ${benefit.titleTone}`}>
                  {benefit.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink/50">
                  {benefit.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
