import assert from 'node:assert/strict';
import test from 'node:test';
import { compareProductDescriptions, productIdentity } from './productIdentity.js';

test('sugere correspondências com mesma referência e cor, preservando versões e modelos', () => {
  assert.equal(productIdentity('GT52 M').color, 'MAGENTA');
  assert.equal(compareProductDescriptions('GT52 M', 'Refil GT52 Magenta'), 'suggested');
  assert.equal(compareProductDescriptions('GT52 M', 'GT52 Ciano'), 'different');
  assert.equal(compareProductDescriptions('GT52 M', 'GT53 Magenta'), 'different');
  assert.equal(compareProductDescriptions('GT52 M', 'GT52 Magenta XL'), 'different');
  assert.equal(compareProductDescriptions('GT52 M', 'GT52'), 'different');
  assert.equal(
    compareProductDescriptions('Tinta Epson 504/544 Yellow', 'Tinta 544 Yellow WIN PRINT'),
    'review',
  );
  assert.equal(
    compareProductDescriptions('Tinta Epson 504/544 Yellow', 'Tinta 544 Cyan WIN PRINT'),
    'different',
  );
});
