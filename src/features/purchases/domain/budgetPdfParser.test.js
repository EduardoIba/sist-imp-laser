import assert from 'node:assert/strict';
import test from 'node:test';
import { extractBudgetLines } from './budgetPdfParser.js';

test('extrai linhas com tabela identificada e exige revisao humana', () => {
  const lines = extractBudgetLines([
    'Fornecedor Exemplo - CNPJ 12.345.678/0001-90',
    'Código Descrição Quantidade Valor unitário Valor total',
    'A-10 Papel sulfite A4 5 12,50 62,50',
    'B-20 Caneta azul 3 2,00 8,00',
    'Subtotal 70,50',
  ]);

  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], {
    supplierCode: 'A-10',
    description: 'Papel sulfite A4',
    quantity: '5',
    unitPrice: '12.5',
    lineTotal: '62.5',
    rawText: 'A-10 Papel sulfite A4 5 12,50 62,50',
    confidence: 'high',
    requiresReview: true,
  });
  assert.equal(lines[1].confidence, 'low');
});

test('nao inventa linhas quando nao encontra cabecalho de itens', () => {
  assert.deepEqual(extractBudgetLines(['Fornecedor 12.345.678/0001-90', 'Total R$ 100,00']), []);
});
