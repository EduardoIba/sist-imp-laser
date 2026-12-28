import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareBudget,
  confirmedBudgetDescriptions,
  suggestSplit,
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

test('BUD-03 BUD-04 toner TN217, rateio entre lotes, histórico e conflitos', () => {
  const doc = {
    id: 'doc',
    company_id: 'a',
    supplier_id: 'v',
    batch_id: 'l1',
    batch_ids: ['l1', 'l2'],
  };
  const rows = ['Toner Brother TN-217', 'Toner 217 Black'].map((description, i) => ({
    id: String(i),
    description,
    batch_id: doc.batch_ids[i],
    batch_sequence: i + 1,
    company_id: 'a',
    supplier_id: 'v',
    quantity: 3 - i,
  }));
  const offer = { description: 'Toner TN217/213 Black 3K Byqualy', quantity: 5 };
  const demand = compareBudget(doc, [
    ...rows,
    { ...rows[0], company_id: 'x' },
    { ...rows[1], batch_id: 'l3' },
  ]).demand;
  assert.deepEqual(demand, rows);
  const result = compareExtractedBudgetLines([offer], demand)[0];
  assert.deepEqual(result.alternatives, rows);
  const splits = suggestSplit(5, result.alternatives);
  assert.deepEqual(
    splits.map((p) => p.quantity),
    [3, 2],
  );
  assert.deepEqual(
    suggestSplit(4, rows).map((p) => p.quantity),
    [3, 1],
  );
  const saved = {
    ...doc,
    items: [{ ...offer, decision: 'accepted', matched_request_id: '0', splits }],
  };
  const history = confirmedBudgetDescriptions(
    [saved, { ...saved, company_id: 'x' }],
    rows,
    'v',
    'a',
  );
  assert.equal(history.length, 2);
  assert.equal(
    compareExtractedBudgetLines([offer], [rows[1]], history.slice(1))[0].confirmedBudgetId,
    'doc',
  );
  for (const description of [
    'Toner TN218',
    'Toner TN217 Cyan',
    'Toner TN217 6K',
    'Toner TN217 Elgin',
    'Cilindro TN217',
  ]) {
    assert.equal(
      compareExtractedBudgetLines([offer], [{ ...rows[0], description }], history)[0].alternatives
        .length,
      0,
      description,
    );
  }
  assert.equal(
    compareExtractedBudgetLines([offer], [{ ...rows[0], description: 'Toner TN217' }])[0]
      .suggestedRequest.id,
    '0',
  );
});

test('BUD-03 rendimento decimal não vira outro modelo ou 5K', () => {
  for (const value of ['1.5K', '1,5K', '1,5 K']) {
    const offer = { description: 'Toner TN217/213 Black ' + value, quantity: 1 };
    const match = (yieldText) =>
      compareExtractedBudgetLines(
        [offer],
        [{ id: 'tn', description: 'Toner TN217 Black ' + yieldText, quantity: 1 }],
      )[0].alternatives.length;
    assert.equal(match('5K'), 0);
    assert.equal(match('1.5K'), 1);
  }
});
