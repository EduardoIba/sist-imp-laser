import test from 'node:test';
import assert from 'node:assert/strict';
import { repairMojibake } from './repairMojibake.js';

test('repairs one or two layers of incorrectly decoded UTF-8', () => {
  assert.equal(repairMojibake('N\u00c3\u00a3o informado'), 'N\u00e3o informado');
  assert.equal(
    repairMojibake('Confer\u00c3\u0192\u00c2\u00aancia atribu\u00c3\u0192\u00c2\u00adda'),
    'Confer\u00eancia atribu\u00edda',
  );
  assert.equal(
    repairMojibake('Produto e observa\u00c3\u0192\u00c2\u00a7\u00c3\u0192\u00c2\u00b5es'),
    'Produto e observa\u00e7\u00f5es',
  );
});

test('preserves normal text and non-string values', () => {
  assert.equal(repairMojibake('R$ 934,08 \u00b7 total'), 'R$ 934,08 \u00b7 total');
  assert.equal(repairMojibake(null), null);
  assert.equal(repairMojibake(42), 42);
});
