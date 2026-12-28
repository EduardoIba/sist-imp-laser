// Install playwright-core under .specs/tools. Every external request is intercepted.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(resolve('.specs/tools/package.json'))('playwright-core');
const server = await createServer({
  server: { host: '127.0.0.1', port: 5187 },
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://example.invalid'),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('fake'),
  },
});
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
page.setDefaultTimeout(6500);
page.on('pageerror', (e) => console.error(e.message));
const base = server.resolvedUrls.local[0];
const item = {
  id: 'req',
  description: 'Cartucho 122XL Black',
  customer_name: 'Zé da Manga',
  quantity: 12,
  purchased_quantity: 0,
  status: 'open',
  batch_id: 'batch1234',
  batch_status: 'confirmed',
  batch_sequence: 1,
  supplier_id: 's',
  supplier_name: 'Potencial',
  created_at: '2026-12-01',
};
const pending = ['A', 'B', 'C'].map((id) => ({
  ...item,
  id,
  description: 'Produto ' + id,
  batch_id: null,
  batch_status: null,
  supplier_id: null,
  supplier_name: null,
  suggested_supplier_id: 's',
  suggested_supplier_name: 'Potencial',
  submission_id: 'group',
}));
const entries = [];
let centered = false;
let rateio = false;
let confirmation;
let fail = true,
  readDenied = false;
const budget = {
  id: 'doc',
  batch_id: item.batch_id,
  supplier_id: 's',
  supplier_name: 'Potencial',
  created_at: item.created_at,
  original_filename: 'cores.pdf',
  storage_path: 'mock',
  items: [],
};
const colors = ['Yellow', 'Magenta'].map((color, i) => ({
  ...item,
  id: 'ink' + i,
  description: 'Tinta Universal ' + color + ' 100ml',
  quantity: 10,
}));
const text = page.getByText.bind(page);
const button = (name) => page.getByRole('button', { name, exact: true });
const goto = (path) => page.goto(base + path);
try {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'importlaser-supabase-session',
      JSON.stringify({ user: { id: 'buyer' }, access_token: 'test' }),
    ),
  );
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (req.url().startsWith(base)) return route.continue();
    const path = new URL(req.url()).pathname;
    const name = path.split('/').at(-1);
    const body = req.postDataJSON?.() || {};
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (name === 'current_profile_role') return reply('comprador');
    if (name === 'list_accessible_companies')
      return reply([
        { company_id: 'a', legal_name: 'Teste', is_active: true, is_default: true },
        { company_id: 'b', legal_name: 'Outra', is_active: true },
      ]);
    if (name === 'load_buyer_workspace')
      return reply({ revision: 1, data: { requests: [], imports: [], sellers: [] } });
    if (name === 'suppliers') return reply([{ id: 's', legal_name: 'Potencial' }]);
    if (centered && name === 'seller_request_details')
      return reply(
        [3, 2].map((n) => ({
          ...item,
          company_id: 'a',
          quantity: n,
          batch_sequence: n,
          batch_id: 'lot' + n,
          id: 'tn' + n,
          description: n === 2 ? 'Toner TN217 BK' : 'Toner 217 Black',
          customer_name: 'Cliente ' + n,
        })),
      );
    if (rateio && name === 'seller_request_details')
      return reply(
        [4, 110, 50].map((quantity, index) => ({
          ...item,
          batch_id: index === 0 ? item.batch_id : 'second',
          batch_sequence: index === 0 ? 1 : 2,
          description: 'Tinta 544 BK',
          quantity,
          id: 'request' + index,
          customer_name: 'Cliente ' + index,
        })),
      );
    if (name === 'confirm_supplier_budget_link') {
      confirmation = body;
      budget.items = [
        {
          id: 'fixture',
          line_number: 1,
          description: body.line_data.description,
          quantity: 110,
          decision: 'accepted',
          splits: body.line_data.splits,
          matched_request_id: body.target_request,
          confirmed_source_key: body.line_data.sourceKey,
        },
      ];
      return reply('fixture');
    }
    if (name === 'seller_request_details') return reply([item, ...pending, ...colors]);
    if (name === 'mock') return reply({ signedURL: '/storage/v1/cores.pdf' });
    if (name === 'cores.pdf') {
      if (centered && process.env.LOCAL_QUOTE)
        return route.fulfill({ contentType: 'application/pdf', path: process.env.LOCAL_QUOTE });
      const stream = centered
        ? [
            [20, 710, 'Referencia'],
            [80, 710, 'Produto'],
            [320, 710, 'Qtde'],
            [355, 710, 'UN'],
            [386, 710, '% IPI'],
            [420, 710, 'Vlr Unitario'],
            [478, 710, 'Vlr Unit + Imp'],
            [547, 710, 'Vlr Total + Imp'],
            [20, 680, '8331'],
            [80, 685, 'CART DE TONER COMPATIVEL C/ TN217/213 BLACK'],
            [80, 674, '3K BYQUALY'],
            [320, 680, '5'],
            [355, 680, 'UN'],
            [386, 680, '3,25'],
            [420, 680, '20,608000'],
            [478, 680, '21,278000'],
            [547, 680, '106,39'],
          ]
            .map(([x, y, t]) => 'BT /F1 9 Tf ' + x + ' ' + y + ' Td (' + t + ') Tj ET')
            .join('\n')
        : rateio
          ? [
              ['Codigo', 'Descricao do produto', 'Qtd', 'UN', 'Vlr unit', 'Vlr total'],
              ['12761', 'Tinta 544 BLACK', '110', 'UN', '3,28', '360,80'],
              ['88888', 'Toner 9999 MAGENTA', '1', 'UN', '2,00', '2,00'],
            ]
              .flatMap((row, n) =>
                row.map(
                  (value, i) =>
                    'BT /F1 9 Tf ' +
                    [20, n ? 64 : 160, 355, 400, 445, 520][i] +
                    ' ' +
                    (710 - n * 25) +
                    ' Td (' +
                    value +
                    ') Tj ET',
                ),
              )
              .join('\n')
          : 'BT /F1 12 Tf 10 700 Td (Yellow Magenta) Tj ET';
      const pdf = [
        '%PDF-1.4',
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
        '2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj',
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> /Contents 4 0 R >> endobj',
        '4 0 obj << /Length ' + stream.length + ' >> stream',
        stream,
        'endstream',
        'endobj',
        'trailer << /Root 1 0 R /Size 5 >>',
        '%%EOF',
      ].join('\n');
      return route.fulfill({ contentType: 'application/pdf', body: pdf });
    }
    if (name === 'list_supplier_budgets') return reply([budget]);
    if (name === 'classify_seller_request' || name === 'classify_seller_requests') {
      const ids = body.targets ?? [body.target];
      for (const row of pending)
        if (ids.includes(row.id))
          Object.assign(row, {
            batch_id: 'new',
            batch_status: 'open',
            supplier_id: body.target_supplier,
            supplier_name: 'Potencial',
          });
      return reply({ classified_count: ids.length });
    }
    if (name === 'record_lot_purchases') {
      assert.equal(body.lines.length, 1);
      body.purchased_quantity = body.lines[0].quantity;
      body.paid_unit_price = body.lines[0].price;
      if (fail) {
        fail = false;
        return reply({ code: 'P0001', message: 'Falha simulada' }, 400);
      }
      const qty = Number(body.purchased_quantity);
      item.purchased_quantity += qty;
      entries.unshift({
        id: body.operation_id,
        product: item.description,
        quantity: qty,
        price: body.paid_unit_price,
        total: (qty * Number(body.paid_unit_price)).toFixed(2),
        supplier: 'Potencial',
        customer: item.customer_name,
      });
      return reply(body.operation_id);
    }
    if (name === 'list_company_purchases')
      return readDenied
        ? reply({ code: '42501' }, 403)
        : reply(body.target_company === 'a' ? entries : []);
    return reply([]);
  });
  await goto('solicitacoes-recebidas');
  await page.locator('summary').filter({ hasText: 'Zé' }).first().click();
  await button('Confirmar fornecedor').first().click();
  await text(/1 item classificado para Potencial/)
    .first()
    .waitFor();
  assert.deepEqual(
    pending.map((r) => r.supplier_id),
    ['s', null, null],
  );
  await page
    .locator('li')
    .filter({ hasText: 'Produto B' })
    .locator('input[type=checkbox]')
    .first()
    .check();
  await page.getByRole('combobox', { name: 'Fornecedor efetivo para itens selecionados' }).click();
  await page.getByRole('option', { name: 'Potencial' }).click();
  await button('Classificar selecionados').click();
  await page.waitForFunction(() => document.body.innerText.includes('1 selecionado(s)') === false);
  assert.deepEqual(
    pending.map((r) => r.supplier_id),
    ['s', 's', null],
  );
  await page.reload();
  await text(/1 itens? aguardando fornecedor/)
    .first()
    .waitFor();
  console.log('LOT-01 LOT-02 classificação individual e em massa OK');
  await goto('lotes-de-compra');
  await text('Lotes abertos', { exact: true }).first().click();
  await page.getByRole('option', { name: 'Lotes fechados' }).click();
  await page.locator('summary').filter({ hasText: 'Fechado' }).first().click();
  const product = page.locator('li').filter({ hasText: 'Cartucho 122XL Black' }).last();
  const form = product;
  await form.getByText('Editar compra').click();
  const qty = form.getByLabel('Quantidade comprada');
  const price = form.getByLabel('Valor unitário pago (R$)');
  const submit = () => form.getByRole('button', { name: 'Registrar compra' }).click();
  await qty.fill('1.5');
  await price.fill('51');
  assert.ok(await form.getByRole('button', { name: 'Registrar compra' }).isDisabled());
  await text(/quantidade inteira/)
    .first()
    .waitFor();
  await qty.fill('5');
  await product.getByRole('checkbox').check();
  await button('Registrar selecionados').click();
  await button('Cancelar').click();
  assert.equal(entries.length, 0);
  await submit();
  await text('Falha simulada').first().waitFor();
  assert.equal(await qty.inputValue(), '5');
  await submit();
  await product.getByText('Compradas: 5', { exact: true }).waitFor();
  assert.match(await product.innerText(), /Saldo a comprar: 7/);
  await form.getByText('Editar compra').click();
  assert.equal(await qty.inputValue(), '7');
  await qty.fill('7');
  await price.fill('51');
  await submit();
  await product.getByText('Compradas: 12', { exact: true }).waitFor();
  assert.match(await product.innerText(), /Saldo a comprar: 0/);
  console.log('BUY-03 BUY-05 BUY-09 cancelamento, falha e parcelas OK');
  await goto('solicitacoes');
  const tab = page.getByRole('tab', { name: 'Compras efetivadas' });
  await tab.click();
  await text('R$ 357,00', { exact: true }).waitFor();
  assert.equal(await page.locator('tbody tr').count(), 2);
  const change = async (name) => {
    await page.getByRole('combobox', { name: /Selecionar empresa ativa/ }).click();
    await page.getByRole('option', { name }).click();
  };
  await change(/Outra/);
  await text('Nenhuma compra efetivada.').waitFor();
  assert.equal(await text('R$ 357,00', { exact: true }).count(), 0);
  await change(/Teste/);
  await text('R$ 357,00', { exact: true }).waitFor();
  readDenied = true;
  await page.getByRole('tab', { name: 'Histórico de solicitações' }).click();
  await tab.click();
  await text(/Acesso negado a esta empresa/).waitFor();
  assert.equal(await text('R$ 357,00', { exact: true }).count(), 0);
  console.log('HIST-01 HIST-03 HIST-04 parcelas e acesso negado OK');
  await goto('orcamentos');
  const missing = page.getByRole('region', { name: 'Solicitações com quantidade faltante' });
  await missing.getByText(/Tinta Universal Yellow/).waitFor();
  // Simulate an unavailable module separately from a valid PDF without a table.
  await page.route('**/extractBudgetPdf.js*', (route) => route.abort('failed'), { times: 1 });
  await button('Reler PDF original').click();
  await page.getByText(/Não foi possível carregar o leitor de PDF/).waitFor();
  assert.equal(confirmation, undefined);
  await page.reload();
  await missing.getByText(/Tinta Universal Yellow/).waitFor();
  console.log('PDFR-03 recuperação após falha de carregamento do leitor');
  budget.items = colors.map((r, i) => ({
    id: 'line' + i,
    line_number: i + 1,
    description: r.description,
    matched_request_id: r.id,
    quantity: 10,
    decision: 'accepted',
    unit_price: 2,
    line_total: 20,
  }));
  await button('Reler PDF original').click();
  await text(/Quantidade ainda não cotada .1./).waitFor({ timeout: 15000 });
  assert.equal(await missing.getByText(/Yellow|Magenta/).count(), 0);
  await button('Reler PDF original').click();
  await button('Reler PDF original').evaluate((el) => {
    if (el.disabled)
      return new Promise((resolve) => {
        const timer = setInterval(() => {
          if (!el.disabled) {
            clearInterval(timer);
            resolve();
          }
        }, 50);
      });
  });
  assert.equal(await missing.getByText(/Yellow|Magenta/).count(), 0);
  assert.equal(
    await page
      .getByRole('region', { name: 'Linhas salvas do orçamento' })
      .locator('article')
      .count(),
    2,
  );
  console.log('PDF-03 releitura e vínculos OK');
  budget.items.push({
    id: 'edit',
    line_number: 3,
    description: 'Cartucho 667XL Preto',
    decision: 'pending',
    matched_request_id: item.id,
    quantity: 1,
    unit_price: 10,
    line_total: 10,
  });
  item.description = 'Cartucho 667XL Preto';
  await page.reload();
  const review = page.getByRole('region', { name: 'Linhas salvas do orçamento' }).locator('form');
  await review.locator('summary').filter({ hasText: 'Revisar ou corrigir dados' }).click();
  const confirmLine = review.getByRole('button', { name: 'Confirmar', exact: true });
  assert.equal(await confirmLine.isEnabled(), true);
  await review.getByLabel('Descrição', { exact: true }).fill('Cartucho LD60007XL Magenta');
  assert.equal(await confirmLine.isDisabled(), true);
  await review.getByRole('combobox').click();
  await page.getByRole('option', { name: /667XL/ }).click();
  assert.equal(await confirmLine.isEnabled(), true);
  await review.getByLabel('Código do fornecedor', { exact: true }).fill('LD60007XL');
  assert.equal(await confirmLine.isDisabled(), true);
  console.log('PDF-02 edição exige nova escolha OK');
  rateio = true;
  budget.batch_ids = [item.batch_id, 'second'];
  budget.items = [];
  await page.reload();
  await button('Reler PDF original').click();
  const lots = page.getByRole('group', { name: /Lotes relacionados/ });
  assert.equal(await lots.locator('input:checked').count(), 2);
  await page.getByText('Solicitações dos lotes selecionados (3)').waitFor();
  console.log('BUD-04 escopo multilote restaurado');
  const split = page.locator('fieldset').filter({ hasText: 'Rateio por prioridade' });
  await split.waitFor({ timeout: 15000 });
  const card = split.locator('xpath=ancestor::form');
  assert.match(await card.innerText(), /Rateio sugerido/);
  assert.doesNotMatch(await card.innerText(), /ambígua|Mais de uma correspondência/);
  const extra = page.locator('form').filter({ hasText: 'Produto sem solicitação' });
  assert.equal(
    await extra.getByRole('button', { name: 'Confirmar', exact: true }).isDisabled(),
    true,
  );
  assert.ok(await card.locator('details:not([open])').count());
  assert.match(await card.innerText(), /3,28/);
  console.log('F09-18 F09-19 F09-25');
  const parts = split.locator('input');
  assert.deepEqual(await parts.evaluateAll((inputs) => inputs.map((i) => i.value)), [
    '4',
    '106',
    '0',
  ]);
  await parts.nth(0).fill('3');
  await parts.nth(1).fill('107');
  await split
    .locator('xpath=ancestor::form')
    .getByRole('button', { name: 'Confirmar', exact: true })
    .click();
  await page.getByText('3 cotadas', { exact: false }).first().waitFor();
  assert.deepEqual(
    confirmation.line_data.splits.map((p) => p.quantity),
    [3, 107],
  );
  await button('Reler PDF original').click();
  await page.getByText('3 cotadas', { exact: false }).first().waitFor();
  assert.equal(await split.count(), 0);
  console.log('INT-06 INT-07 PDF sintético, rateio ajustado e releitura');
  centered = true;
  confirmation = null;
  budget.items = [];
  budget.batch_id = 'lot2';
  budget.batch_ids = ['lot2', 'lot3'];
  await page.reload();
  for (let i = 0; i < 2; i++) {
    await button('Reler PDF original').click();
    await split.waitFor({ timeout: 15000 });
    await button('Reler PDF original').evaluate((el) => {
      if (el.disabled) throw Error('Extração pendente');
    });
    assert.deepEqual(await parts.evaluateAll((inputs) => inputs.map((i) => i.value)), ['2', '3']);
    assert.equal(confirmation, null);
    assert.match(await card.innerText(), /8331/);
    assert.match(await card.innerText(), /106,39/);
  }
  await Promise.all([
    page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith('/confirm_supplier_budget_link'),
    ),
    card.getByRole('button', { name: 'Confirmar', exact: true }).click(),
  ]);
  assert.equal(
    confirmation.line_data.original.description,
    'CART DE TONER COMPATIVEL C/ TN217/213 BLACK 3K BYQUALY',
  );
  assert.equal(
    confirmation.line_data.description,
    'TONER COMPATIVEL COM TN217/213 BLACK 3K BYQUALY',
  );
  assert.equal(confirmation.line_data.unitPrice, '21.278');
  assert.equal(confirmation.line_data.lineTotal, '106.39');
  assert.deepEqual(confirmation.line_data.splits, [
    { requestId: 'tn2', quantity: 2 },
    { requestId: 'tn3', quantity: 3 },
  ]);
  console.log('PDFR-02 PDFR-03 8331, descrição, valores, releitura e confirmação explícita 2+3');
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-800));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
