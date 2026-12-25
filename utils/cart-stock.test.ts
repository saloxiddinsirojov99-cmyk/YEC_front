import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Carpet, RollInventory } from '../types/carpet.ts';
import { getRollRequestedLengthCm, isCartItemOutOfStock } from './cart-stock.ts';

const line = (
  widthCm?: number,
  lengthCm?: number,
  quantity = 1,
  carpetId = 'c1',
) => ({ carpetId, widthCm, lengthCm, quantity });

const roll = (overrides: Partial<RollInventory> = {}): RollInventory => ({
  id: 'r1',
  carpetId: 'c1',
  widthCm: 400,
  originalLengthCm: 25000,
  currentLengthCm: 25000,
  reservedLengthCm: 0,
  pricePerM2: 100000,
  ...overrides,
});

const carpet = (overrides: Partial<Carpet> = {}): Carpet => ({
  id: 'c1',
  name: 'Antique',
  price: '100000',
  size: '',
  material: '',
  images: [],
  categoryId: 'cat1',
  stock: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

test('ROLL carpet uses roll_inventories for requested width and length', () => {
  const metraj = carpet({
    type: 'ROLL',
    productType: 'METRAJ',
    stock: 0,
    rollInventories: [roll()],
  });

  assert.equal(isCartItemOutOfStock(line(400, 100), metraj), false);
  assert.equal(isCartItemOutOfStock(line(400, 25000), metraj), false);
  assert.equal(isCartItemOutOfStock(line(400, 25001), metraj), true);
  assert.equal(isCartItemOutOfStock(line(200, 100), metraj), true);
});

test('ROLL carpet respects reserved length', () => {
  const metraj = carpet({
    type: 'ROLL',
    productType: 'METRAJ',
    rollInventories: [roll({ currentLengthCm: 300, reservedLengthCm: 250 })],
  });

  assert.equal(isCartItemOutOfStock(line(400, 50), metraj), false);
  assert.equal(isCartItemOutOfStock(line(400, 51), metraj), true);
});

test('ROLL availability multiplies lengthCm by quantity across all cart lines of same carpet and width', () => {
  const metraj = carpet({
    type: 'ROLL',
    productType: 'METRAJ',
    rollInventories: [roll({ currentLengthCm: 400, reservedLengthCm: 0 })],
  });
  const lineA = line(400, 100, 2);
  const lineB = line(400, 150, 1);
  const otherWidth = line(200, 300, 5);
  const otherCarpet = line(400, 300, 5, 'c2');
  const lines = [lineA, lineB, otherWidth, otherCarpet];

  assert.equal(getRollRequestedLengthCm(lines, 'c1', 400), 350);
  assert.equal(isCartItemOutOfStock(lineA, metraj, lines), false);
  assert.equal(isCartItemOutOfStock(lineB, metraj, lines), false);

  const tightRoll = carpet({
    type: 'ROLL',
    productType: 'METRAJ',
    rollInventories: [roll({ currentLengthCm: 350, reservedLengthCm: 0 })],
  });
  assert.equal(isCartItemOutOfStock(lineA, tightRoll, lines), false);

  const shortRoll = carpet({
    type: 'ROLL',
    productType: 'METRAJ',
    rollInventories: [roll({ currentLengthCm: 349, reservedLengthCm: 0 })],
  });
  assert.equal(isCartItemOutOfStock(lineA, shortRoll, lines), true);
});

test('READY carpet behaviour is unchanged', () => {
  const readySoldOut = carpet({ type: 'READY', stock: 0 });
  const readyAvailable = carpet({ type: 'READY', stock: 3 });

  assert.equal(isCartItemOutOfStock(line(200, 300), readySoldOut), true);
  assert.equal(isCartItemOutOfStock(line(200, 300), readyAvailable), false);
});
