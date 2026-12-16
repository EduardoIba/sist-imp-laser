import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareBudget,
  compareExtractedBudgetLines,
  reconcileBudgetCandidates,
} from './budgetComparison.js';

test('aproveita uma única linha legada incompleta sem unir produtos ambíguos', () => {
  const item = { id: 'old', matched_request_id: 'win', decision: 'pending', description: 'la' };
  const candidate = {
    sourceKey: 'source',
    suggestedRequest: { id: 'win' },
    description: 'Tinta 544',
  };
  assert.deepEqual(reconcileBudgetCandidates([candidate], [item]), [{ ...candidate, id: 'old' }]);
  assert.deepEqual(
    reconcileBudgetCandidates([candidate, { ...candidate, sourceKey: 'other' }], [item]),
    [candidate, { ...candidate, sourceKey: 'other' }],
  );
  assert.deepEqual(
    reconcileBudgetCandidates(
      [candidate],
      [{ ...item, decision: 'accepted', confirmed_source_key: 'source' }],
    ),
    [],
  );
});

test('reaproveita uma decisão confirmada como sugestão sem resolver conflitos automaticamente', () => {
  const demand = [{ id: '1', description: 'Refil GT52 Magenta', quantity: 2 }];
  const matches = compareExtractedBudgetLines(
    [{ description: 'CÓDIGO DO FORNECEDOR', quantity: 2 }],
    demand,
    [{ original: 'CODIGO DO FORNECEDOR', requested: 'REFIL GT52 MAGENTA', budgetId: 'saved' }],
  );
  assert.equal(matches[0].confirmedBudgetId, 'saved');
  assert.equal(matches[0].suggestedRequest.id, '1');
  const suggestions = compareExtractedBudgetLines(
    [{ description: 'GT52 M', quantity: 2 }],
    [...demand, { id: '2', description: 'GT52 Magenta', quantity: 3 }],
  );
  assert.equal(suggestions[0].ambiguous, true);
  assert.equal(suggestions[0].suggestedRequest, null);
});

test('compara apenas o lote do orçamento e contabiliza correções, faltas e itens sem vínculo', () => {
  const request = { id: 'a', supplier_id: 's', batch_id: 'b', quantity: 5, description: 'Azul X2' };
  const missing = { ...request, id: 'b' };
  const other = { ...request, id: 'c', batch_id: 'outro' };
  const result = compareBudget(
    {
      supplier_id: 's',
      batch_id: 'b',
      items: [
        { matched_request_id: 'a', description: 'Vermelho X2', quantity: 1, decision: 'accepted' },
        {
          matched_request_id: 'a',
          description: 'Azul X2',
          quantity: 10,
          corrected_quantity: 3,
          decision: 'corrected',
        },
        { matched_request_id: 'b', quantity: 5, decision: 'kept_pending' },
        { matched_request_id: 'c', quantity: 5 },
      ],
    },
    [request, missing, other],
  );
  assert.deepEqual(result.demand, [request, missing]);
  assert.deepEqual(result.missing, [
    { request, quoted: 4 },
    { request: missing, quoted: 0 },
  ]);
  assert.equal(result.lines[0].descriptionDifference, true);
  assert.equal(result.lines[1].commercialDifference, true);
  assert.equal(result.lines[3].request, undefined);
});

test('linhas fracionadas respeitam a precisão de quantidade do orçamento', () => {
  const request = { id: 'a', supplier_id: 's', batch_id: 'b', quantity: 0.3 };
  const result = compareBudget(
    {
      supplier_id: 's',
      batch_id: 'b',
      items: [
        { matched_request_id: 'a', quantity: 0.1, decision: 'accepted' },
        { matched_request_id: 'a', quantity: 0.2, decision: 'accepted' },
      ],
    },
    [request],
  );
  assert.deepEqual(result.missing, []);
  assert.equal(result.lines[0].commercialDifference, false);
});

test('sugestões de linhas extraídas mantêm os vínculos sob revisão humana', () => {
  const unique = { id: 'a', description: 'Cilíndro X2 Azul', quantity: 5 };
  const ambiguous = { id: 'b', description: 'Rolo X3', quantity: 1 };
  const result = compareExtractedBudgetLines(
    [
      { description: 'cilindro X2 azul', quantity: 4 },
      { description: 'Rolo X3', quantity: 1 },
      { description: 'Cilindro X2 Vermelho', quantity: 5 },
    ],
    [unique, ambiguous, { ...ambiguous, id: 'c' }],
  );
  assert.equal(result[0].suggestedRequest, unique);
  assert.equal(result[0].quantityDifference, true);
  assert.equal(result[0].matched_request_id, undefined);
  assert.equal(result[1].ambiguous, true);
  assert.equal(result[1].suggestedRequest, null);
  assert.equal(result[2].suggestedRequest, null);
});
