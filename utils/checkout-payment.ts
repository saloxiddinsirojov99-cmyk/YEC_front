export const FREE_DELIVERY_THRESHOLD = 5_000_000;

export type PaymentScenario = 'PREPAYMENT_REQUIRED' | 'FLEXIBLE_PAYMENT';

export interface PaymentScenarioEvaluation {
  totalAmount: number;
  scenario: PaymentScenario;
  isFreeDelivery: boolean;
  allowsCashOnDelivery: boolean;
  requiresOnlinePrepayment: boolean;
  deliveryLabel: string;
  paymentRequirementLabel: string;
}

export function evaluatePaymentScenario(totalAmount: number): PaymentScenarioEvaluation {
  const safeTotal = Number.isFinite(totalAmount) ? Math.max(0, totalAmount) : 0;
  const qualifiesFree = safeTotal >= FREE_DELIVERY_THRESHOLD;

  return {
    totalAmount: safeTotal,
    scenario: qualifiesFree ? 'FLEXIBLE_PAYMENT' : 'PREPAYMENT_REQUIRED',
    isFreeDelivery: qualifiesFree,
    allowsCashOnDelivery: qualifiesFree,
    requiresOnlinePrepayment: !qualifiesFree,
    deliveryLabel: qualifiesFree ? "Bepul (0 so'm)" : 'Pullik (administrator kelishadi)',
    paymentRequirementLabel: qualifiesFree
      ? 'Online yoki yetkazilganda naqd'
      : "Yetkazib berishdan oldin online to'lov",
  };
}

export interface CheckoutDraftItem {
  carpetId: string;
  name: string;
  image?: string;
  material?: string;
  size?: string;
  quantity: number;
  unitPrice: number;
  originalLineTotal: number;
  finalLineTotal: number;
}

export interface CheckoutPaymentDraft {
  draftOrderNumber: string;
  createdAt: string;
  customerName: string;
  phone: string;
  phone2: string;
  address: string;
  locationLat: number;
  locationLng: number;
  isInTashkent: boolean;
  comment: string;
  promoCode?: string;
  deliveryDateString?: string;
  deliveryLabel?: string;
  items: CheckoutDraftItem[];
  originalTotal: number;
  discountTotal: number;
  finalTotal: number;
  termsAccepted: boolean;
}

const DRAFT_STORAGE_KEY = 'yec_checkout_payment_draft_v1';

export function saveCheckoutPaymentDraft(draft: CheckoutPaymentDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCheckoutPaymentDraft(): CheckoutPaymentDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutPaymentDraft;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}
