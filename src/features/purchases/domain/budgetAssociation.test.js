import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { extractBudgetPdf } from './extractBudgetPdf.js';
import {
  compareBudget,
  compareExtractedBudgetLines,
  confirmedBudgetDescriptions,
  reconcileBudgetCandidates,
} from './budgetComparison.js';
import { budgetDescriptionDiffers } from './budgetIdentity.js';

const request = {
  id: 'a',
  description: 'Tinta Universal Yellow 100ml -',
  quantity: 100,
  batch_id: 'b',
  supplier_id: 's',
  status: 'open',
};
const line = {
  description: 'Tinta XF Corante UNI YL 100 ML',
  quantity: '100',
  unitPrice: '3.38',
  lineTotal: '338',
  sourceKey: '1:1:test',
};
const suggest = (candidate, requests) => compareExtractedBudgetLines([candidate], requests)[0];

test('tinta universal exige cor, volume e tipo compatíveis e aceita abreviações', () => {
  for (const [short, long] of [
    ['BK', 'Black'],
    ['CY', 'Ciano'],
    ['MG', 'Magenta'],
    ['YL', 'Yellow'],
  ]) {
    const description = 'Tinta UNI ' + short + ' 100 ML';
    const demand = { ...request, description: 'Tinta Universal ' + long + ' 100ml -' };
    assert.equal(suggest({ ...line, description }, [demand]).suggestedRequest, demand);
    assert.equal(budgetDescriptionDiffers(description, demand.description), false);
  }
  for (const description of [
    'Tinta Universal Yellow 1L',
    'Tinta Universal CY 100ml',
    'Tinta Universal Pigmentada Yellow 100ml',
    'Tinta Universal 100ml',
    'Cartucho 667XL Black',
  ]) {
    assert.equal(suggest(line, [{ ...request, description }]).suggestedRequest, null);
    assert.ok(budgetDescriptionDiffers(line.description, description));
  }
  assert.equal(suggest(line, []).suggestedRequest, null);
});

test('não usa quantidade para escolher entre clientes nem mistura lotes', () => {
  const other = { ...request, id: 'b', customer_name: 'Outro', quantity: 30 };
  const { demand } = compareBudget({ batch_id: 'b', supplier_id: 's' }, [
    request,
    other,
    { ...request, batch_id: 'fora' },
    { ...request, status: 'cancelled' },
  ]);
  const result = suggest(line, demand);
  assert.equal(result.suggestedRequest, null);
  assert.deepEqual(result.alternatives, [request, other]);
});

test('não presume equivalência de modelos nem aceita versões divergentes do histórico', () => {
  const cartridge = { ...line, description: 'Cartucho LD60007XL Black 14ML' };
  const different = { ...request, description: 'Cartucho 667XL Black' };
  const history = [
    {
      original: cartridge.description.toUpperCase(),
      requested: different.description.toUpperCase(),
    },
  ];
  assert.equal(
    compareExtractedBudgetLines([cartridge], [different], history)[0].suggestedRequest,
    null,
  );
  assert.equal(
    budgetDescriptionDiffers('Tinta UNI CY 0,1 L', 'Tinta universal ciano 100ml'),
    false,
  );
  assert.equal(budgetDescriptionDiffers('Tinta UNI CY 0,1 L', 'Tinta universal ciano 1L'), true);
});

test('releitura preserva linha manual e correções, sinaliza conflito e não aumenta saldo', () => {
  const saved = {
    id: 'm',
    matched_request_id: 'a',
    description: 'Tinta universal amarelo 100ml',
    quantity: 100,
    unit_price: 3.38,
    line_total: 338,
    decision: 'accepted',
  };
  const candidate = suggest(line, [request]);
  const budget = { batch_id: 'b', supplier_id: 's', items: [saved] };
  const before = structuredClone(budget);
  for (let i = 0; i < 2; i++)
    assert.deepEqual(reconcileBudgetCandidates([candidate], budget.items), []);
  assert.deepEqual(budget, before);
  assert.deepEqual(compareBudget(budget, [request]).missing, []);
  const corrected = { ...saved, decision: 'corrected', corrected_quantity: 40 };
  assert.equal(reconcileBudgetCandidates([candidate], [corrected])[0].possibleDuplicate, true);
  assert.deepEqual(compareBudget({ ...budget, items: [corrected] }, [request]).missing, [
    { request, quoted: 40 },
  ]);
  assert.deepEqual(compareBudget({ ...budget, items: [] }, [request]).missing, [
    { request, quoted: 0 },
  ]);
});

if (process.env.BUDGET_SNAPSHOT && process.env.BUDGET_TEST_PDF)
  test('PDF e lote de homologação em leitura', async () => {
    const { budget, requests } = JSON.parse(
      Buffer.from(process.env.BUDGET_SNAPSHOT, 'base64').toString(),
    );
    const lines = (
      await extractBudgetPdf(new Blob([await readFile(process.env.BUDGET_TEST_PDF)]))
    ).map((row, index) => ({
      ...row,
      sourceKey:
        row.pageNumber + ':' + index + ':' + (row.sourceTextBeforeContinuation ?? row.rawText),
    }));
    const { demand, missing } = compareBudget(budget, requests);
    const results = compareExtractedBudgetLines(
      lines,
      demand,
      confirmedBudgetDescriptions([budget], requests, budget.supplier_id),
    );
    const pending = reconcileBudgetCandidates(results, budget.items);
    console.table(
      results.map((row, index) => ({
        index,
        request: row.suggestedRequest?.description,
        ambiguous: row.ambiguous,
        pending: pending.some((i) => i.sourceKey === row.sourceKey),
      })),
    );
    assert.equal(lines.length, 10);
    assert.equal(
      lines.reduce((s, l) => s + Number(l.quantity), 0),
      429,
    );
    assert.equal(
      lines.reduce((s, l) => s + Math.round(Number(l.lineTotal) * 100), 0),
      310926,
    );
    assert.deepEqual(
      results.map((i) => i.suggestedRequest?.description?.trim() ?? null),
      [
        'Cartucho 122XL Black',
        'Cartucho 662XL Black',
        null,
        null,
        'Rolo pressor Brother HL5240/5340/',
        'Solução de limpeza  1L -',
        'Tinta Universal Black 100ml -',
        'Tinta Universal Cyan 100ml -',
        'Tinta Universal Magenta 100ml -',
        'Tinta Universal Yellow 100ml -',
      ],
    );
    assert.deepEqual(
      pending.map((i) => i.supplierCode),
      [2, 3, 5, 7, 8].map((i) => lines[i].supplierCode),
    );
    assert.equal(missing.length, 5);
    assert.deepEqual([lines[0].totalDifference, lines[2].totalDifference], ['0.03', '-0.01']);
  });

test('PDF-01 reconhece cor e universal em outras famílias e fornecedores', () => {
  for (const [short, full] of [
    ['BK', 'Preto'],
    ['CY', 'Cyan'],
    ['MG', 'Magenta'],
    ['YL', 'Amarelo'],
  ]) {
    const description = 'Toner 122XL Universal ' + full;
    assert.equal(budgetDescriptionDiffers('Toner 122XL UNI ' + short, description), false);
    assert.equal(
      suggest({ ...line, description: 'Toner 122XL UNI ' + short }, [{ ...request, description }])
        .suggestedRequest?.id,
      request.id,
    );
  }
});
test('PDF-02 não sugere modelo conflitante mesmo com código interno igual ao modelo pedido', () => {
  assert.equal(
    suggest({ ...line, description: 'Cartucho LD60007XL Black', supplierCode: '667XL' }, [
      { ...request, description: 'Cartucho 667XL Preto' },
    ]).suggestedRequest,
    null,
  );
});
test('PDF-03 releitura preserva Yellow e Magenta de Zé da Manga e conta cada ID uma vez', () => {
  const demand = ['Yellow', 'Magenta'].map((color, i) => ({
    ...request,
    id: String(i),
    customer_name: 'Zé da Manga',
    description: 'Tinta Universal ' + color + ' 100ml',
    quantity: 10,
  }));
  const items = demand.map((r, i) => ({
    id: r.id,
    matched_request_id: r.id,
    description: r.description,
    decision: 'accepted',
    quantity: i ? 10 : 4,
    confirmed_source_key: 'key' + i,
  }));
  const budget = {
    batch_id: request.batch_id,
    supplier_id: request.supplier_id,
    items: [...items, items[0]],
  };
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(compareBudget(budget, demand).missing, [{ request: demand[0], quoted: 4 }]);
    assert.deepEqual(
      reconcileBudgetCandidates(
        items.map((item) => ({ sourceKey: item.confirmed_source_key })),
        items,
      ),
      [],
    );
  }
});
test('PDF-04 conserva divergência Master 226040072', () => {
  const item = {
    supplier_code: '226040072',
    quantity: '336',
    unit_price: '2.78',
    line_total: '934.42',
  };
  const [row] = compareBudget({ items: [item] }, []).lines;
  assert.equal(row.line_total, '934.42');
  assert.equal(row.calculatedTotal, '934.08');
  assert.equal(Math.abs(Number(row.totalDifference)), 0.34);
  assert.equal(row.pdfTotalDifference, true);
});

test('PDF-01 separa o sufixo de cor sem misturar modelos ou cores', () => {
  const candidate = { description: 'Cartucho 667XL-BK' };
  const target = { ...request, description: 'Cartucho 667XL Preto' };
  assert.equal(suggest(candidate, [target]).suggestedRequest, target);
  for (const description of ['Cartucho 667XL Magenta', 'Cartucho 667 Preto']) {
    assert.equal(suggest(candidate, [{ ...target, description }]).suggestedRequest, null);
  }
});
