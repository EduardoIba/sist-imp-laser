import test from 'node:test';
import assert from 'node:assert/strict';
import { associate, inspectPlan } from './inspectionPlan.js';
import { localCandidates } from './receivingWorkflow.js';
import { compareExtractedBudgetLines } from '../../purchases/domain/budgetComparison.js';

import { descriptions, codes, fresh, demo } from './matching.fixture.js';
const pending = demo.map(([product_name, pending_quantity], i) => ({
  product_name,
  pending_quantity,
  request_id: i + 1,
  company_id: 'b',
  supplier_id: 'm',
  batch_sequence: 1,
  created_at: String(i),
}));
const items = descriptions.map((description, id) => ({
  id,
  description,
  company_id: 'b',
  invoiced_quantity: fresh[id][1],
  received: String(id === 4 ? 45 : fresh[id][1]),
  unit: 'UN',
  supplier_product_code: codes[id],
}));
const preview = (memory = []) => items.map((x) => associate(x, pending, 'm', memory));
const rows = (xs) => inspectPlan(xs, pending, [], 'm').rows;
const allocated = (xs) => rows(xs).reduce((n, r) => n + r.allocated_quantity, 0);
test('MAT-01 demanda da apresentação separa falta de compra de modelo incompleto', () => {
  const xs = preview();
  assert.deepEqual(
    xs.map((x) => x.localRequests),
    [[], [1, 3], [4], [2, 5], [], [6], [8]],
  );
  assert.match(xs[0].reason, /Nenhuma compra/);
  assert.match(xs[4].reason, /confirmação/);
  assert.equal(allocated(xs), 26);
  assert.deepEqual(
    rows(xs)
      .filter((r) => r.item_id === 3)
      .map((r) => r.purchase_request_id),
    [2],
  );
  assert.ok(
    inspectPlan(xs, pending, [], 'm').issues.some(
      (i) => i.row?.request_id === 5 && i.quantity === 2,
    ),
  );
  assert.deepEqual(
    localCandidates(xs[4], pending, 'm').map((r) => r.request_id),
    [7],
  );
  xs[4].localRequests = [7];
  assert.equal(allocated(xs), 71);
});
test('MAT-01 mesma identidade técnica nos dois módulos e rejeição de incompatibilidades', () => {
  for (const [i, [description]] of fresh.entries()) {
    const p = [{ ...pending[0], product_name: description }];
    assert.deepEqual(associate(items[i], p, 'm').localRequests, [1]);
    assert.ok(
      compareExtractedBudgetLines([items[i]], [{ id: '1', description }])[0].suggestedRequest,
    );
  }
  for (const [i, name] of [
    [0, 'Toner CB541 YL'],
    [1, 'Toner CB542X Y'],
    [4, 'Toner CE285X'],
    [4, 'Toner CE285A 5K'],
    [4, 'Toner Brother CE285A'],
    [5, 'Toner 1010'],
    [5, 'Lâmina WB HP1010'],
    [5, 'Lâmina DB Samsung 1010'],
    [6, 'Lâmina DB D203 2K'],
  ]) {
    const p = [{ ...pending[0], product_name: name }];
    assert.deepEqual(localCandidates(items[i], p, 'm'), [], name);
    if (i === 0) assert.match(associate(items[i], p, 'm').reason, /cor/);
  }
});
test('MAT-02 memória exata, isolada, revisável e sem sobrepor conflito', () => {
  const h = {
    company_id: 'b',
    supplier_id: 'm',
    original: descriptions[4],
    code: codes[4],
    requested: 'Toner CE285',
  };
  assert.equal(allocated(preview([h])), 71);
  for (const changes of [
    { company_id: 'z' },
    { supplier_id: 'z' },
    { code: 'x' },
    { original: 'Toner CE285X' },
  ])
    assert.equal(allocated(preview([{ ...h, ...changes }])), 26);
  const conflict = preview([h, { ...h, requested: 'Toner CE285X' }]);
  assert.equal(allocated(conflict), 26);
  assert.match(conflict[4].reason, /divergente/);
});

test('MAT-01 MAT-02 versões, cores contraditórias e histórico que diverge de candidato único', () => {
  for (const [description, requested] of [
    ['Toner CB542-X Y', 'Toner CB542 Y'],
    ['Toner CB542 Y C', 'Toner CB542 Y'],
    ['Toner CE285A V2', 'Toner CE285A'],
  ]) {
    const p = [{ ...pending[0], product_name: requested }];
    assert.deepEqual(localCandidates({ ...items[0], description }, p, 'm'), [], description);
    assert.deepEqual(
      compareExtractedBudgetLines([{ description }], [{ id: 1, description: requested }])[0]
        .alternatives,
      [],
    );
  }
  const suggestion = compareExtractedBudgetLines(
    [{ description: 'Toner CE285A', supplierCode: '1' }],
    [{ id: 1, description: 'Toner Brother CE285A' }],
    [{ original: 'TONER CE285A', code: '1', requested: 'TONER HP CE285A' }],
  )[0];
  assert.equal(suggestion.suggestedRequest, null);
  assert.match(suggestion.matchReason, /divergente/);
  assert.ok(suggestion.ambiguous);
});
