import test from 'node:test';
import assert from 'node:assert/strict';
import {
  budgetLineDifference,
  calculateBudgetLine,
  exactDecimalEqual,
  formatScaled,
  quantityDifference,
  sumQuantities,
} from './budgetDecimals.js';

test('preserva os valores do PDF e calcula a divergência Master com aritmética decimal exata', () => {
  assert.equal(calculateBudgetLine('336', '2.78'), '934.08');
  assert.equal(budgetLineDifference('336', '2.78', '934.42'), '0.34');
  assert.equal(budgetLineDifference('1', '1.005', '1.01'), '0.00');
});

test('soma quantidades fracionadas sem erro binário e compara valores por escala explícita', () => {
  assert.equal(formatScaled(sumQuantities(['0.1', '0.2']), 4), '0.3');
  assert.equal(quantityDifference('0.3000', '0.3'), false);
  assert.equal(exactDecimalEqual('2.780000', '2.78'), true);
  assert.equal(exactDecimalEqual('2.780001', '2.78'), false);
});
