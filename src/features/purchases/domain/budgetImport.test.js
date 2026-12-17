import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { extractBudgetPdf } from './extractBudgetPdf.js';
import { extractPositionedBudgetLines } from './budgetPdfParser.js';
import { compareExtractedBudgetLines, reconcileBudgetCandidates } from './budgetComparison.js';

// Coordenadas arredondadas do PDF de homologação, apenas a tabela de produtos.
// prettier-ignore
const table = [
  [[32,64,"Referência"],[109,132,"Produto"],[362,380,"Prom."],[398,413,"Qtde"],[417,427,"UN"],[435,449,"%IPI"],[466,498,"Vlr Unitário"],[513,540,"Vlr Unit +"],[553,583,"Vlr Total +"]],
  [[506,540,"Imp + Desp"],[549,583,"Imp + Desp"]],
  [[18,26,"(1)"],[32,108,"CART LD122XL BK 12ML"],[109,296,"CART DE TINTA COMPATIVEL C/ LD1000122XL BLACK 12ML"],[361,376,"NAO"],[406,413,"12"],[417,427,"UN"],[436,448,"3,25"],[484,500,"55,28"],[523,539,"57,07"],[562,582,"684,87"]],
  [[18,26,"(2)"],[32,108,"CART LD662XL BK 11ML"],[109,296,"CART DE TINTA COMPATIVEL C/ LD1000662XL BLACK 11ML"],[361,376,"NAO"],[410,413,"1"],[417,427,"UN"],[436,448,"3,25"],[484,500,"56,23"],[523,539,"58,06"],[565,582,"58,06"]],
  [[18,26,"(3)"],[32,99,"CART LD 60007XL BK"],[109,289,"CART DE TINTA COMPATIVEL C/ LD60007XL BLACK 14ML"],[361,376,"NAO"],[410,413,"7"],[417,427,"UN"],[436,448,"3,25"],[484,500,"71,56"],[523,539,"73,89"],[562,582,"517,22"]],
  [[18,26,"(4)"],[32,99,"CART LD 60007XL CL"],[109,295,"CART DE TINTA COMPATIVEL C/ LD60007XL COLORS 13ML"],[361,376,"NAO"],[410,413,"5"],[417,427,"UN"],[436,448,"3,25"],[484,500,"71,40"],[523,539,"73,72"],[562,582,"368,60"]],
  [[18,26,"(5)"],[32,100,"LPR 8080 PRETO - HF"],[109,325,"ROLO DE PRESSAO (PRESSURE ROLLER) PRETO BROTHER HL5240"],[361,376,"NAO"],[410,413,"3"],[417,427,"UN"],[436,448,"6,50"],[484,500,"27,17"],[523,539,"28,94"],[565,582,"86,82"]],
  [[109,201,"5340 DCP8060 8080 8085 - HF"]],
  [[18,26,"(6)"],[32,108,"XF SL-A ULTRA BLUE 1L"],[109,280,"SOLUCAO DE LIMPEZA X-FULL (SL-A) ULTRA BLUE 1L"],[361,376,"NAO"],[410,413,"1"],[417,427,"UN"],[436,448,"3,25"],[484,500,"40,38"],[523,539,"41,69"],[565,582,"41,69"]],
  [[18,26,"(7)"],[32,100,"XF CORANTE UNI. BK"],[109,304,"TINTA XF CORANTE UNIVERSAL BK P/ TODAS IMPRESSORAS"],[361,376,"NAO"],[402,413,"100"],[417,427,"UN"],[436,448,"0,00"],[487,500,"3,38"],[526,539,"3,38"],[562,582,"338,00"]],
  [[109,285,"DESKTOP (EPSON/ CANON / HP/ BROTHER/ LEX) 100ML"]],
  [[18,26,"(8)"],[32,100,"XF CORANTE UNI. CY"],[109,304,"TINTA XF CORANTE UNIVERSAL CY P/ TODAS IMPRESSORAS"],[361,376,"NAO"],[402,413,"100"],[417,427,"UN"],[436,448,"0,00"],[487,500,"3,38"],[526,539,"3,38"],[562,582,"338,00"]],
  [[109,285,"DESKTOP (EPSON/ CANON / HP/ BROTHER/ LEX) 100ML"]],
  [[18,26,"(9)"],[32,102,"XF CORANTE UNI. MG"],[109,306,"TINTA XF CORANTE UNIVERSAL MG P/ TODAS IMPRESSORAS"],[361,376,"NAO"],[402,413,"100"],[417,427,"UN"],[436,448,"0,00"],[487,500,"3,38"],[526,539,"3,38"],[562,582,"338,00"]],
  [[109,285,"DESKTOP (EPSON/ CANON / HP/ BROTHER/ LEX) 100ML"]],
  [[18,30,"(10)"],[32,99,"XF CORANTE UNI. YL"],[109,303,"TINTA XF CORANTE UNIVERSAL YL P/ TODAS IMPRESSORAS"],[361,376,"NAO"],[402,413,"100"],[417,427,"UN"],[436,448,"0,00"],[487,500,"3,38"],[526,539,"3,38"],[562,582,"338,00"]],
  [[109,285,"DESKTOP (EPSON/ CANON / HP/ BROTHER/ LEX) 100ML"]],
  [[401,413,"429"]],
];

const descriptions = [
  'Cartucho 122XL preto 12 ml',
  'Cartucho LD662XL preto 11ml',
  'Cartucho 60007XL preto',
  'Cartucho 60007XL colorido',
  'Rolo pressão Brother 8080 preto',
  'Solução limpeza X-Full Ultra Blue 1L',
  ...['preto', 'ciano', 'magenta', 'amarelo'].map(
    (color) => 'Tinta universal corante ' + color + ' 100 ml',
  ),
];

function validate(items) {
  assert.equal(items.length, 10);
  assert.equal(
    items.reduce((sum, item) => sum + Number(item.quantity), 0),
    429,
  );
  assert.deepEqual(
    items.map((i) => [i.quantity, i.baseUnitPrice, i.ipiRate, i.unitPrice, i.lineTotal]),
    [
      ['12', '55.28', '3.25', '57.07', '684.87'],
      ['1', '56.23', '3.25', '58.06', '58.06'],
      ['7', '71.56', '3.25', '73.89', '517.22'],
      ['5', '71.4', '3.25', '73.72', '368.6'],
      ['3', '27.17', '6.5', '28.94', '86.82'],
      ['1', '40.38', '3.25', '41.69', '41.69'],
      ...Array(4).fill(['100', '3.38', '0', '3.38', '338']),
    ],
  );
  assert.equal(items[0].supplierCode, 'CART LD122XL BK 12ML');
  assert.match(items[4].description, /DCP8060 8080 8085/);
  for (const item of items.slice(6)) assert.match(item.description, /100ML$/);
  const requests = descriptions.map((description, id) => ({
    id: String(id),
    description,
    quantity: items[id].quantity,
  }));
  const linked = compareExtractedBudgetLines(items, requests.reverse());
  assert.deepEqual(
    linked.map((i) => i.suggestedRequest?.id),
    descriptions.map((_, id) => String(id)),
  );
  assert.ok(linked.every((i) => !i.ambiguous && !i.quantityDifference));
  const keyed = linked.map((item, index) => ({ ...item, sourceKey: index + ':' + item.rawText }));
  assert.deepEqual(
    reconcileBudgetCandidates(
      keyed,
      keyed.map((i) => ({ confirmed_source_key: i.sourceKey })),
    ),
    [],
  );
}

test('tabela com referências compostas, IPI, totais finais e 429 unidades', () => {
  validate(
    extractPositionedBudgetLines([
      table.map((row) => row.map(([x, end, text]) => ({ x, end, text }))),
    ]),
  );
});

if (process.env.BUDGET_TEST_PDF)
  test('PDF original via PDF.js', async () => {
    validate(await extractBudgetPdf(new Blob([await readFile(process.env.BUDGET_TEST_PDF)])));
  });

test('não escolhe por quantidade e não mistura modelo, cor, volume ou tipo', () => {
  const line = { supplierCode: 'LD60007XL', description: 'Cartucho preto 12ML', quantity: '5' };
  const requests = ['Cartucho 60007XL preto', 'Cartucho LD60007XL BK'].map((description, id) => ({
    id,
    description,
    quantity: id + 4,
  }));
  const [ambiguous] = compareExtractedBudgetLines([line], requests);
  assert.equal(ambiguous.ambiguous, true);
  assert.equal(ambiguous.suggestedRequest, null);
  const competing = compareExtractedBudgetLines(
    [line, { ...line, quantity: '2' }],
    requests.slice(0, 1),
  );
  assert.ok(competing.every((item) => item.ambiguous && !item.suggestedRequest));
  for (const description of [
    'Cartucho 60007XL colorido',
    'Cartucho 60007 preto',
    'Cartucho 60007XL BK 14ml',
    'Toner 60007XL BK',
  ]) {
    assert.equal(
      compareExtractedBudgetLines([line], [{ description, quantity: 5 }])[0].suggestedRequest,
      null,
    );
  }
});
