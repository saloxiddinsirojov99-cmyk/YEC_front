import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatCarpetSize,
  formatDimension,
  formatMeterageDimension,
  formatRollSize,
} from './size.ts';

test('formatDimension normalises READY sizes to metres', () => {
  assert.equal(formatDimension('250x600'), '2.5x6');
  assert.equal(formatDimension('200 SM X 300 SM'), '2x3');
  assert.equal(formatDimension('2,5x3,5'), '2.5x3.5');
  assert.equal(formatDimension('2x3'), '2x3');
  assert.equal(formatDimension('2.50'), '2.5');
  assert.equal(formatDimension('6.00'), '6');
});

test('formatRollSize / formatMeterageDimension keeps roll representation', () => {
  assert.equal(formatRollSize(80), '80 sm');
  assert.equal(formatMeterageDimension('120 sm'), '120 sm');
  assert.equal(formatRollSize(400), '4 m');
  assert.equal(formatMeterageDimension(2500), '25 m');
  assert.equal(formatRollSize('ROLL'), '');
});

test('formatCarpetSize dispatches by product type', () => {
  assert.equal(formatCarpetSize('250x600', false), '2.5x6');
  assert.equal(formatCarpetSize(80, true), '80 sm');
  assert.equal(formatCarpetSize('ROLL', true), 'ROLL');
});
