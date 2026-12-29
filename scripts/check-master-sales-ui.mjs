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
const requests = [];
const purchases = [];
let activeCompany = 'a';
const button = (name) => page.getByRole('button', { name, exact: true });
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
    if (name === 'current_profile_role') return reply('administrador');
    if (name === 'list_accessible_companies')
      return reply([
        { company_id: 'a', legal_name: 'Teste', is_active: true, is_default: true },
        { company_id: 'b', legal_name: 'Outra', is_active: true },
      ]);
    if (name === 'load_buyer_workspace')
      return reply({ revision: 1, data: { requests: [], imports: [], sellers: [] } });
    if (name === 'purchase_occurrences')
      return reply([
        {
          id: 'oc',
          company_id: body.target_company,
          invoice_number: '43',
          product_name: 'Tinta teste',
          product_code: 'FISCAL-09',
          supplier_name: 'Fornecedor',
          quantity: 2,
          description: 'Falta física',
          status: 'open',
          destinations: [{ customer: 'Cliente fiscal', batch: 27, code: 'SOL-000111' }],
        },
        { id: 'oc2', company_id: 'outra', description: 'Fora de escopo' },
      ]);
    if (name === 'receiving_details')
      return reply([
        {
          company_id: body.target_company,
          request_id: 'R1',
          supplier_id: 's',
          product_name: 'Toner',
          supplier_name: 'Master',
          customer_name: 'Cliente',
          request_code: 'SOL-000111',
          batch_sequence: 27,
          pending_quantity: 4,
        },
      ]);
    if (name === 'cancel_purchase_reservation') {
      const row = requests.find((r) => r.id === 'A');
      assert.equal(body.target_company, row.company_id);
      assert.equal(body.reservation, 'reserve');
      assert.equal(body.expected_balance, 1);
      assert.equal(body.reason_text, 'Mudança de prazo');
      Object.assign(row.reservations[0], {
        quantity: 0,
        original_quantity: 1,
        cancelled_at: '2026-12-23',
        cancelled_quantity: 1,
        cancellation_reason: body.reason_text,
      });
      return reply(1);
    }
    if (name === 'purchase_followup') {
      const row = requests.find((r) => r.id === body.target);
      if (body.vendor)
        row.reservations = [
          {
            id: 'reserve',
            supplier_name: 'Alternativo',
            supplier_id: body.vendor,
            quantity: Number(body.amount),
            purchased_quantity: 0,
            price: body.reference_price,
            batch_id: 'dest',
            batch_status: 'open',
            batch_sequence: 29,
          },
        ];
      else row.unavailable = body.reason_text;
      return reply('recorded');
    }
    if (name === 'record_lot_purchases') {
      for (const line of body.lines) {
        purchases.push({ ...line, bulk: body.bulk, paid_unit_price: line.price });
        requests.find((r) => r.id === line.request_id).purchased_quantity += Number(line.quantity);
      }
      return reply(body.operation_id);
    }
    if (name === 'record_company_purchase') {
      purchases.push(body);
      requests.find((r) => r.id === body.target).purchased_quantity += Number(
        body.purchased_quantity,
      );
      return reply('11111111-1111-1111-1111-111111111111');
    }
    if (name === 'suppliers')
      return reply([
        { id: 's', legal_name: 'Potencial' },
        { id: 'alt', legal_name: 'Alternativo' },
      ]);

    if (name === 'classify_seller_request' || name === 'classify_seller_requests') {
      const ids = body.targets ?? [body.target];
      for (const r of requests)
        if (ids.includes(r.id))
          Object.assign(r, { supplier_id: 's', batch_id: 'batch', batch_status: 'open' });
      return reply({ classified_count: ids.length });
    }
    if (name === 'list_supplier_budgets')
      return reply([
        {
          id: 'master',
          batch_id: 'batch',
          supplier_id: 's',
          supplier_name: 'Master',
          original_filename: 'master.pdf',
          created_at: '2026-12-17',
          items: [
            {
              id: 'row',
              supplier_code: '226040072',
              description: 'Master',
              line_number: 1,
              quantity: 336,
              unit_price: '2.78',
              line_total: '934.42',
              decision: 'accepted',
            },
          ],
        },
      ]);
    if (name === 'list_sefaz_history')
      return reply({ administrative: [], connection_tests: [], manifestations: [] });
    if (name === 'list_company_purchases' && requests.some((r) => r.id === 'A')) {
      assert.equal(body.target_company, 'a');
      return reply(
        ['A', 'A', 'C'].map((request, i) => ({
          id: i,
          request,
          request_code: 'SOL-000123',
          supplier: 'Potencial',
          product: 'Produto ' + request,
          quantity: 1,
          price: '2.780001',
          total: '2.78',
          date: '2026-12-22',
        })),
      );
    }
    if (name === 'list_company_purchases')
      return reply(
        [1, 2].map((n) => ({
          id: n,
          product: 'Cartucho',
          request: 'id-interno',
          request_code: 'SOL-000123',
          quantity: n,
          total: '51.00',
          price: '51.00',
        })),
      );
    if (name === 'user_profiles') return reply([{ full_name: 'Master' }]);
    if (name === 'seller_request_details')
      return reply(requests.filter((r) => r.company_id === body.target_company));
    if (name === 'cancel_seller_submission' || name === 'cancel_seller_request') {
      assert.equal(body.target_company, 'a');
      for (const row of requests)
        if (body.target === row.id || body.submission === row.submission_id)
          row.status = 'cancelled';
      return reply(null);
    }
    if (name === 'save_seller_submission') {
      if (body.submission) {
        for (const item of body.items)
          Object.assign(
            requests.find((r) => r.id === item.id),
            item,
          );
        return reply(body.submission);
      }
      for (const item of body.items)
        requests.push({
          ...item,
          company_id: body.target_company,
          id: 'item',
          author_name: 'Master',
          status: 'open',
          customer_name: body.customer_name,
          quoted_unit_price: item.unitPrice,
          submission_id: 'group',
          created_at: '2026-12-17T10:00:00Z',
        });
      return reply('group');
    }
    return reply([]);
  });
  await page.goto(base + 'vendas/nova-solicitacao');
  await page.getByLabel('Cliente', { exact: true }).fill('Cliente teste');
  await page.getByLabel('Produto / descrição', { exact: true }).fill('Cartucho');
  await page.getByLabel('Valor unitário (R$)', { exact: true }).fill('5');
  await button('Cadastrar solicitação').click();
  await page.getByText('Solicitação cadastrada.').waitFor();
  await button('Histórico').click();
  await page.locator('summary').filter({ hasText: 'Cliente teste' }).click();
  await page.getByText('Cartucho', { exact: true }).waitFor();
  await page.getByText('Autor: Master').waitFor();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].company_id, activeCompany);
  await button('Compras').click();
  await button('Lotes de compra').click();
  await page.waitForURL('**/lotes-de-compra');
  await button('Vendas').click();
  await button('Histórico').click();
  await page.waitForURL('**/minhas-solicitacoes');
  console.log('VEN-01 VEN-03 cadastro Master e navegação OK');
  await page.locator('summary').filter({ hasText: 'Cliente teste' }).click();
  await button('Editar solicitação').click();
  await page.getByLabel('Produto / descrição', { exact: true }).fill('Alterado');
  await button('Salvar alterações').click();
  await page.getByText('Alterações salvas.').waitFor();
  await button('Histórico').click();
  await page.locator('summary').filter({ hasText: 'Cliente teste' }).click();
  await page.getByText('Alterado', { exact: true }).waitFor();
  await button('Cancelar solicitação').click();
  await button('Cancelar').click();
  assert.equal(requests[0].status, 'open');
  await button('Cancelar solicitação').click();
  await button('Confirmar').click();
  await page.locator('li').getByText('Cancelada', { exact: true }).waitFor();
  requests.push(
    { ...requests[0], id: 'blocked', status: 'open', sales_locked: true },
    { ...requests[0], id: 'free', status: 'open' },
  );
  await page.reload();
  await page.locator('summary').filter({ hasText: 'Cliente teste' }).click();
  assert.equal(await button('Cancelar solicitação').isDisabled(), true);
  assert.equal(await button('Cancelar produto').count(), 1);
  await button('Cancelar produto').click();
  await page.getByText('Produto cancelado.').waitFor();
  assert.equal(requests[1].status, 'open');
  assert.equal(requests[2].status, 'cancelled');
  console.log('VEN-04 VEN-05 VEN-06 edição e cancelamentos OK');
  await page.goto(base + 'solicitacoes');
  await page.getByRole('tab', { name: 'Compras efetivadas' }).click();
  await page.getByText('SOL-000123', { exact: true }).nth(1).waitFor();
  assert.equal(await page.getByText('id-interno').count(), 0);
  console.log('SOL-01 código exibido em ambas as parcelas');
  const products = ['A', 'B', 'C'].map((id) => ({
    ...requests[0],
    id,
    description: 'Produto ' + id,
    status: 'open',
    suggested_supplier_id: 's',
  }));
  requests.splice(0, requests.length, ...products);
  await page.goto(base + 'solicitacoes-recebidas');
  await page.locator('summary').filter({ hasText: 'Cliente teste' }).click();
  await button('Confirmar fornecedor').first().click();
  await page
    .getByText('1 item classificado para Potencial. Agora aparece em Lotes de compra.', {
      exact: true,
    })
    .first()
    .waitFor();
  for (const suffix of ['B', 'C'])
    await page
      .locator('li')
      .filter({ hasText: 'Produto ' + suffix })
      .locator('input[type=checkbox]')
      .check();
  await page.getByRole('combobox', { name: 'Fornecedor efetivo para itens selecionados' }).click();
  await page.getByRole('option', { name: 'Potencial' }).click();
  await button('Classificar selecionados').click();
  await page
    .getByText('2 itens classificados para Potencial. Agora aparecem em Lotes de compra.', {
      exact: true,
    })
    .first()
    .waitFor();
  console.log('CHECK-01 quantidade, fornecedor e destino OK');
  for (const row of requests)
    Object.assign(row, {
      supplier_name: 'Potencial',
      batch_status: 'confirmed',
      batch_sequence: 27,
      quoted_unit_price: row.id === 'A' ? 2.78 : null,
      quantity: 5,
      purchased_quantity: row.id === 'A' ? 2 : 0,
    });
  await page.goto(base + 'lotes-de-compra');
  await page.getByText('Lotes abertos', { exact: true }).first().click();
  await page.getByRole('option', { name: 'Lotes fechados' }).click();
  await page.getByPlaceholder('Cliente, produto, vendedor ou fornecedor').fill('Potencial');
  await page.locator('summary').filter({ hasText: 'Potencial' }).click();
  const rowA = page.locator('li').filter({ hasText: 'Produto A' }).last();
  assert.match(await rowA.innerText(), /Saldo a comprar: 3/);
  assert.ok(await rowA.getByRole('button', { name: 'Registrar compra' }).isEnabled());
  assert.equal(
    await page
      .getByText(/Ocorrências de conferência|Alertas de conferência ativos|FISCAL-09/)
      .count(),
    0,
  );
  const quick = rowA.getByLabel('Usar saldo e referência');
  const amount = rowA.getByLabel('Quantidade comprada');
  assert.equal(await amount.isVisible(), false);
  assert.equal(await quick.count(), 0);
  await rowA.getByRole('checkbox').check();
  await button('Registrar selecionados').click();
  await button('Cancelar').click();
  assert.equal(purchases.length, 0);
  await rowA.getByText('Editar compra').click();
  assert.equal(await amount.inputValue(), '3');
  assert.equal(await rowA.getByLabel('Valor unitário pago (R$)').inputValue(), '2.78');
  await amount.fill('1');
  await rowA.getByLabel('Valor unitário pago (R$)').fill('2,780001');
  const searchLot = page.getByPlaceholder('Cliente, produto, vendedor ou fornecedor');
  await searchLot.fill('Produto B');
  assert.equal(await rowA.count(), 0);
  assert.ok(await button('Registrar selecionados').isDisabled());
  await searchLot.fill('Produto A');
  assert.equal(await amount.inputValue(), '1');
  assert.equal(await rowA.getByLabel('Valor unitário pago (R$)').inputValue(), '2,780001');
  await rowA.getByText('Registrar compra').click();
  await rowA.getByText('Saldo a comprar: 2').waitFor();
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0].paid_unit_price, '2.780001');
  assert.equal(purchases[0].quantity, '1');
  await searchLot.fill('Potencial');
  await page.evaluate(() => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          copied = text;
        },
        readText: async () => copied,
      },
    });
  });
  const snapshot = structuredClone(requests);
  await button('Gerar solicitação de orçamento').click();
  const message = await page.getByLabel('Pedido para Potencial').inputValue();
  assert.ok(message.startsWith('Potencial Teste\n\nOlá!'));
  assert.match(message, /02 un. — Produto A — R\$ 2,78/);
  assert.doesNotMatch(message, /Cliente teste|SOL-/);
  await button('Copiar mensagem Potencial').click();
  assert.equal(
    (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\\r', ''),
    message,
  );
  await button('Fechar pedido').click();
  assert.deepEqual(requests, snapshot);
  assert.equal(purchases.length, 1);
  console.log('INT-12 cópia de saldo sem dados internos ou gravações');
  console.log('INT-10 sugestão, cancelamento e edição de parcela');
  const rowB = page.locator('li').filter({ hasText: 'Produto B' }).last();
  assert.ok(await rowB.getByRole('checkbox').isDisabled());
  const manual = rowB.getByLabel('Valor unitário pago (R$)');
  assert.ok(await manual.isVisible());
  assert.equal(await manual.inputValue(), '');
  assert.ok(await rowB.getByRole('checkbox').isDisabled());
  const rowC = page.locator('li').filter({ hasText: 'Produto C' }).last();
  await rowC.getByText('Sem disponibilidade').click();
  await rowC.getByLabel('Motivo da indisponibilidade').fill('Sem estoque');
  await rowC.getByText('Registrar pendência').click();
  await rowC.getByText('Sem disponibilidade · Sem estoque').waitFor();
  assert.equal(purchases.length, 1);
  console.log('INT-08 INT-10 indisponível sem compra e preço manual sem referência');
  console.log('HOM-05 lote fechado filtrado com fornecedor, saldo e ação');
  await button('Histórico de compras de Produto A').click();
  const table = page.locator('table');
  await table.waitFor();
  assert.equal(await table.locator('tbody tr').count(), 2);
  assert.doesNotMatch(await table.innerText(), /Produto C/);
  for (const value of ['R$ 2,780001', 'R$ 2,78', '22/12/2026', 'Potencial', 'SOL-000123'])
    assert.equal(await table.getByText(value, { exact: true }).count(), 2);
  console.log('HOM-04 parcelas com datas, SOL e preços precisos');
  await button('Histórico de compras de Produto B').click();
  await page.getByText('Nenhuma compra para este item.').waitFor();
  assert.equal(await table.count(), 0);
  console.log('HOM-03 item da empresa isolado de outro com mesmo SOL');
  const sidebar = page.locator('.il-sidebar');
  const dimensions = () =>
    sidebar.evaluate((el) => {
      const style = getComputedStyle(el);
      const button = getComputedStyle(el.querySelector('button'));
      return [
        style.width,
        style.padding,
        style.backgroundColor,
        button.padding,
        button.height,
        button.fontSize,
      ];
    });
  const reference = await dimensions();
  async function navigate(group, label) {
    if ((await button(group).getAttribute('aria-expanded')) === 'false')
      await button(group).click();
    await button(label).click();
    await sidebar.locator('[aria-current=page]').filter({ hasText: label }).waitFor();
    assert.deepEqual(await dimensions(), reference);
  }
  await navigate('Compras', 'Relatórios de compras');
  const buyerFilter = page.getByPlaceholder('Cliente, vendedor ou produto');
  await buyerFilter.fill('Laser');
  assert.equal(new URL(page.url()).pathname, '/relatorios-compras');
  await navigate('Conferência', 'Relatórios de conferência');
  assert.equal(new URL(page.url()).pathname, '/relatorios-conferencia');
  const receivingFilter = page.getByPlaceholder('NF-e, chave ou fornecedor');
  await receivingFilter.fill('827638');
  await navigate('Vendas', 'Histórico');
  await navigate('Administração', 'Empresas e acessos');
  await navigate('Compras', 'Relatórios de compras');
  assert.equal(await buyerFilter.inputValue(), 'Laser');
  await navigate('Conferência', 'Relatórios de conferência');
  assert.equal(await receivingFilter.inputValue(), '827638');
  await navigate('Compras', 'Lotes de compra');
  assert.equal(
    await page.getByPlaceholder('Cliente, produto, vendedor ou fornecedor').inputValue(),
    'Potencial',
  );
  await page.locator('summary').filter({ hasText: 'Potencial' }).waitFor();
  console.log('HOM-02 relatórios separados e filtros por setor');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    (await sidebar.boundingBox()).width,
    await sidebar.evaluate((el) => el.parentElement.clientWidth),
  );
  await navigateMobile();
  async function navigateMobile() {
    await button('Conferência').click();
    await button('Relatórios de conferência').click();
    await receivingFilter.waitFor();
    assert.equal(
      (await sidebar.boundingBox()).width,
      await sidebar.evaluate((el) => el.parentElement.clientWidth),
    );
  }
  await page.setViewportSize({ width: 1366, height: 800 });
  console.log('HOM-01 sidebar uniforme nos quatro setores e largura móvel');
  await page.goto(base + 'pendencias-compras');
  await page.getByText(/SOL-000111 · Lote 27 · A receber 4/).waitFor();
  await page.getByText(/FISCAL-09 · Tinta teste · Fornecedor · NF-e 43/).waitFor();
  await page.getByText(/Cliente fiscal · Lote 27 · SOL-000111/).waitFor();
  assert.equal(await page.getByText(/Fora de escopo/).count(), 0);
  const filterAlerts = page.getByLabel('Pesquisar', { exact: true }).first();
  await filterAlerts.fill('inexistente');
  assert.equal(await page.getByText(/FISCAL-09/).count(), 0);
  await filterAlerts.fill('');
  await page.getByText(/FISCAL-09/).waitFor();
  console.log('END-02 END-05 F09-23');
  await page.getByText(/Saldo total a comprar 2/).waitFor();
  assert.equal(await page.getByText('Produto B', { exact: true }).count(), 0);
  await rowA.getByText('Reservar saldo em outro fornecedor').click();
  await rowA.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Alternativo' }).click();
  await rowA.getByLabel('Quantidade a reservar').fill('1');
  await rowA.getByLabel('Preço unitário previsto').fill('5,40');
  await rowA.getByText('Reservar no lote aberto').click();
  await button('Confirmar').click();
  await rowA.getByText('Saldo a comprar: 1').waitFor();
  await rowA.getByText(/Lote 29 · Alternativo · aguarda fechamento/).waitFor();
  await quick.check();
  await rowA.getByText('Registrar compra').click();
  await button('Confirmar').click();
  await rowA.getByText('Saldo a comprar: 0').waitFor();
  assert.equal(purchases.length, 2);
  assert.equal(purchases[1].purchased_quantity, '1');
  assert.equal(purchases[1].paid_unit_price, '2.78');
  console.log('INT-09 INT-10 reserva parcial e compra integral do saldo livre');
  await rowA.getByText('Cancelar reserva', { exact: true }).click();
  const release = rowA.getByRole('button', { name: 'Liberar saldo reservado' });
  assert.ok(await release.isDisabled());
  await rowA.getByLabel('Motivo do cancelamento').fill('Mudança de prazo');
  await release.click();
  await button('Cancelar').click();
  assert.equal(requests.find((r) => r.id === 'A').reservations[0].quantity, 1);
  await release.click();
  await button('Confirmar').click();
  await rowA.getByText(/Reserva cancelada · 1 liberadas/).waitFor();
  await rowA.getByText('Saldo a comprar: 1').waitFor();
  assert.equal(purchases.length, 2);
  console.log('END-03 confirmação e retorno à origem');
  requests.push({
    ...requests[0],
    id: 'other',
    batch_id: 'other',
    batch_sequence: 28,
    description: 'Outro lote',
  });
  await page.goto(base + 'orcamentos');
  const article = page.locator('article').filter({ hasText: '226040072' });
  const content = (await article.innerText()).replace(/\s+/g, ' ');
  for (const label of [
    'Quantidade 336',
    'Valor unitário R$ 2,78',
    'Total no PDF R$ 934,42',
    'Total calculado R$ 934,08',
    'difere do total calculado em R$ 0,34',
  ])
    assert.ok(content.includes(label), label);
  const lots = page.getByRole('group', { name: /Lotes relacionados/ });
  const current = lots.getByRole('checkbox', { name: /Lote 27/ });
  assert.equal(await current.isChecked(), true);
  await current.uncheck();
  await lots.getByRole('checkbox', { name: /Lote 28/ }).check();
  assert.equal(await current.isChecked(), false);
  assert.equal(await article.count(), 0);
  assert.equal(await page.getByText('Produto A', { exact: true }).count(), 0);
  console.log('INT-05 troca de lote oculta o orçamento antigo');
  console.log('CHECK-02 Master 226040072 diferença de R$ 0,34 OK');
  requests.splice(3);
  requests.forEach((r) =>
    Object.assign(r, {
      purchased_quantity: 0,
      reservations: [],
      unavailable: null,
      quoted_unit_price: 2.78,
      quantity: 5,
    }),
  );
  await page.goto(base + 'lotes-de-compra');
  await page.getByText('Lotes abertos', { exact: true }).first().click();
  await page.getByRole('option', { name: 'Lotes fechados' }).click();
  await page.locator('summary').filter({ hasText: 'Potencial' }).first().click();
  await page.getByLabel('Selecionar todos').check();
  await rowA.getByText('Editar compra').click();
  await rowA.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Alternativo' }).click();
  await rowA.getByLabel('Quantidade comprada').fill('2');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.LOT_CAPTURE)
      await page.screenshot({
        animations: 'disabled',
        path: process.env.LOT_CAPTURE + '/lotes-' + width + '.png',
        fullPage: true,
      });
  }
  await rowB.getByRole('checkbox').uncheck();
  await button('Registrar selecionados').click();
  await button('Confirmar').click();
  await rowA.getByText('Saldo a comprar: 3').waitFor();
  assert.equal(purchases.length, 4);
  assert.equal(purchases.findLast((p) => p.request_id === 'A').supplier_id, 'alt');
  await button('Registrar todas as compras').click();
  await button('Confirmar').click();
  await rowA.getByText('Saldo a comprar: 0').waitFor();
  assert.equal(purchases.length, 6);
  assert.deepEqual(
    requests.map((r) => r.purchased_quantity),
    [5, 5, 5],
  );
  assert.equal(
    purchases.slice(-4).every((line) => line.bulk),
    true,
  );
  assert.equal(purchases[0].bulk, false);
  assert.ok(await button('Registrar todas as compras').isDisabled());
  console.log('LOT-14 regressão integrada de compras individuais e em massa com saldos esgotados');
  console.log('LOT-03 LOT-04 LOT-05 LOT-07 LOT-08 LOT-12 individual, selecionados e todas');
  const template = requests[0];
  requests.splice(
    0,
    requests.length,
    ...[
      ['Toner 285A', 20.6],
      ['Toner CE285A -', 20.6],
      ['Lâmina DB 1010', 1.38],
      ['Lâmina DB 1010', 1.39],
    ].map(([description, quoted_unit_price], i) => ({
      ...template,
      id: 'test' + i,
      description,
      quoted_unit_price,
      purchased_quantity: 0,
      quantity: i < 2 ? 23 : 5,
    })),
  );
  const untouched = structuredClone(requests);
  await page.goto(base + 'lotes-de-compra');
  await page.getByText('Lotes abertos', { exact: true }).first().click();
  await page.getByRole('option', { name: 'Lotes fechados' }).click();
  await page.locator('summary').filter({ hasText: 'Potencial' }).first().click();
  const selectOne = page.getByLabel('Selecionar Toner 285A', { exact: true });
  await selectOne.check();
  const preview = page.getByLabel('Pedido para Potencial');
  await button('Gerar solicitação de orçamento').click();
  assert.match(await preview.inputValue(), /23 un. — Toner 285A/);
  assert.doesNotMatch(await preview.inputValue(), /CE285A|Lâmina/);
  await button('Fechar pedido').click();
  await selectOne.uncheck();
  await button('Gerar solicitação de orçamento').click();
  const consolidated = await preview.inputValue();
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal(
    await page.getByText(/Agrupar manualmente|Confirmar agrupamento|Escolher preço/).count(),
    0,
  );
  assert.match(consolidated, /46 un. — Toner 285A — R\$ 20,60/);
  assert.ok(consolidated.includes('05 un. — Lâmina DB 1010 — R$ 1,38'));
  assert.ok(consolidated.includes('05 un. — Lâmina DB 1010 — R$ 1,39'));
  await page.getByText('3 linhas · 56 un.').waitFor();
  await selectOne.check();
  assert.doesNotMatch(await preview.inputValue(), /Lâmina/);
  await button('Fechar pedido').click();
  assert.deepEqual(requests, untouched);
  assert.equal(purchases.length, 6);
  console.log('Cotação automática sem diálogo, seleção e preços separados sem gravação');
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-700));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
