import type { CartItem } from '../types/cart.ts';
import type { Carpet, RollInventory } from '../types/carpet.ts';

type CartLine = Pick<CartItem, 'carpetId' | 'widthCm' | 'lengthCm' | 'quantity'>;

/**
 * Total centimetres requested from rolls of the same carpet and width,
 * across all cart lines (lengthCm * quantity per line).
 */
export function getRollRequestedLengthCm(
  items: readonly CartLine[],
  carpetId: string,
  widthCm?: number,
): number {
  return items
    .filter(
      (item) =>
        item.carpetId === carpetId &&
        (item.widthCm ?? null) === (widthCm ?? null),
    )
    .reduce(
      (sum, item) =>
        sum +
        Number(item.lengthCm ?? 0) *
          Math.max(1, Number(item.quantity ?? 1)),
      0,
    );
}

/**
 * Decides whether a cart row shows "Tugagan".
 * READY carpets keep their existing stock === 0 rule.
 * ROLL (metraj) carpets have no inventory_items rows; they are available only
 * when a roll of the requested width covers the summed requested length.
 */
export function isCartItemOutOfStock(
  item: CartLine,
  carpet?: Carpet | null,
  allItems: readonly CartLine[] = [item],
): boolean {
  if (!carpet) return false;

  if (carpet.type !== 'ROLL') {
    return carpet.stock === 0;
  }

  const rolls = carpet.rollInventories ?? [];
  const roll: RollInventory | undefined =
    item.widthCm == null
      ? rolls.find(
          (r) => Number(r.currentLengthCm) - Number(r.reservedLengthCm) > 0,
        )
      : rolls.find((r) => Number(r.widthCm) === Number(item.widthCm));

  if (!roll) return true;

  const availableCm = Number(roll.currentLengthCm) - Number(roll.reservedLengthCm);
  const requestedCm = getRollRequestedLengthCm(
    allItems,
    item.carpetId,
    item.widthCm,
  );
  return !(availableCm > 0 && availableCm >= requestedCm);
}
