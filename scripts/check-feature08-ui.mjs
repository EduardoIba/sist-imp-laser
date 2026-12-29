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
page.setDefaultTimeout(12000);
page.on('pageerror', (e) => console.error(e.message));
const base = server.resolvedUrls.local[0];
const requests = [];
let localMode = false;
let stored = false;
let saved = [];
let complete = false;
let followUp = false,
  posted = false;
let profile = 'administrador';
const key = '35261198765432000199550010000001231111111110';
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
    if (name === 'current_profile_role') return reply(profile);
    if (followUp) {
      const now = new Date().toISOString();
      const row = {
        invoice_id: 'local',
        request_id: 'r0',
        supplier_id: 's',
        supplier_name: 'Fixture',
        customer_name: 'Cliente 0',
        product_name: 'Tinta 544 BK',
        batch_sequence: 1,
        confirmed_at: now,
        occurred_at: now,
      };
      if (name === 'suppliers') return reply([{ id: 's', trade_name: 'Fixture' }]);
      if (name === 'receiving_inspections')
        return reply([{ invoice_id: 'local', status: 'completed', completed_at: now }]);
      if (name === 'receiving_details')
        return reply(posted ? [] : [{ ...row, pending_quantity: 2 }]);
      if (name === 'occurrences')
        return reply([
          {
            invoice_id: 'local',
            id: 'x',
            status: posted ? 'resolved' : 'open',
            description: 'Falta física',
            occurrence_type: 'shortage',
            created_at: now,
          },
        ]);
      if (name === 'receiving_movements')
        return reply([
          { ...row, event_id: 'x', kind: posted ? 'late' : 'shortage', unit: 'UN', quantity: 2 },
          { ...row, event_id: 'y', kind: 'original', quantity: 8 },
        ]);
      if (name === 'record_late_receipt') {
        assert.equal(body.target_company, 'a');
        assert.equal(body.amount, '2');
        assert.equal(body.issue_id, 'x');
        assert.equal(body.observation, 'Entrega');
        assert.equal(posted, false);
        posted = true;
        return reply(body.operation_id);
      }
    }
    if (stored && name === 'invoices')
      return reply([
        {
          id: 'local',
          company_id: 'a',
          access_key: key,
          invoice_number: '123',
          status: complete ? 'received' : 'imported',
          issued_at: '2026-12-01',
          supplier_id: 's',
        },
      ]);
    if (localMode && name === 'invoice_items')
      return reply([
        {
          id: 'localLine',
          invoice_id: 'local',
          description: 'Tinta X-Full L504/544 Black 70ml',
          unit: 'UN',
          item_number: 1,
          invoiced_quantity: 10,
          product_id: null,
        },
      ]);
    if (localMode && name === 'receiving_details')
      return reply(
        [6, 4].map((pending_quantity, i) => ({
          company_id: 'a',
          request_id: 'r' + i,
          supplier_id: 's',
          customer_name: 'Cliente ' + i,
          product_name: 'Tinta 544 BK',
          batch_sequence: i + 1,
          pending_quantity,
        })),
      );
    if (stored && name === 'invoice_items')
      return reply([
        {
          id: 'line',
          invoice_id: 'local',
          description: 'Produto de teste local',
          invoiced_quantity: 10,
          product_id: 'p',
          unit: 'UN',
          item_number: 1,
        },
      ]);
    if (stored && name === 'products') return reply([{ id: 'p', name: 'Toner', unit: 'UN' }]);
    if (stored && name === 'receiving_details')
      return reply(
        [2, 1].map((n) => ({
          request_id: String(n),
          product_id: 'p',
          supplier_id: 's',
          pending_quantity: 6,
          batch_sequence: n,
          customer_name: 'Cliente ' + n,
        })),
      );
    if (stored && name === 'inspection_items') return reply(saved);
    if (name === 'save_inspection' || name === 'review_inspection') {
      assert.deepEqual(body.items, [
        { id: 'line', received: '10', productId: 'p', notes: '', substitutionDecision: '' },
      ]);
      if (name === 'review_inspection' && !body.approved)
        return reply({
          saved: false,
          plan: {
            items: body.items,
            balances: [1, 2].map((n) => ({
              request_id: String(n),
              supplier_id: 's',
              product_id: 'p',
              pending_quantity: 6,
              customer_name: 'Cliente ' + n,
            })),
            rows: [6, 4].map((allocated_quantity, i) => ({
              allocated_quantity,
              item_id: 'line',
              purchase_request_id: String(i + 1),
              customer_name: 'Cliente ' + (i + 1),
              product_name: 'Toner',
            })),
            alerts: [],
          },
        });
      saved = [
        { invoice_id: 'local', invoice_item_id: 'line', received_quantity: 10, product_id: 'p' },
      ];
      complete = !!body.approved;
      return reply({ saved: complete });
    }
    if (stored && name === 'distribution_items') {
      assert.equal(new URL(req.url()).searchParams.get('invoice_id'), 'eq.local');
      requests.push(name);
      return reply(
        complete
          ? [6, 4].map((allocated_quantity, index) => ({
              item_id: 'line',
              purchase_request_id: String(index + 1),
              allocated_quantity,
              customer_name: 'Cliente ' + (index + 1),
              product_name: 'Toner',
            }))
          : [],
      );
    }
    if (name === 'list_accessible_companies')
      return reply([
        { company_id: 'a', legal_name: 'Teste', is_active: true, is_default: true },
        { company_id: 'b', legal_name: 'Outra', is_active: true },
      ]);

    if (name === 'user_profiles') return reply([{ full_name: 'Conferente' }]);
    if (name === 'meudanfe-lookup') {
      requests.push(name);
      assert.equal(body.accessKey, key);
      return reply({ code: 'F0815', error: 'private SQL' }, 422);
    }
    if (name === 'submit_invoice_xml') {
      requests.push(name);
      return reply({ code: 'F0803' });
    }
    if (name === 'sefaz-lookup') {
      requests.push(name);
      return reply({ job_id: 'demo', status: 'processing' });
    }
    return reply([]);
  });
  await page.goto(base + 'nova-conferencia');
  const input = page.locator('#rx-access-key');
  await input.fill(key);
  await input.press('Enter');
  await page
    .getByText(/Numeração de item conflitante/)
    .first()
    .waitFor();
  assert.ok(!(await page.locator('body').innerText()).includes('private SQL'));
  await page.screenshot({
    path: '.specs/features/feature-08/captures/conferencia-simulada.png',
    fullPage: true,
  });
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.xml',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      '<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe' + key + '"/></NFe>',
    ),
  });
  await button('Carregar XML').click();
  await page
    .getByText(/Fornecedor inativo/)
    .first()
    .waitFor();
  await button('Consultar SEFAZ (A1)').click();
  await page.waitForTimeout(500);
  assert.deepEqual(requests, ['meudanfe-lookup', 'submit_invoice_xml', 'sefaz-lookup']);
  stored = true;
  for (profile of ['administrador', 'conferente']) {
    requests.length = 0;
    await page.goto(base + 'nova-conferencia');
    await input.fill(key);
    await input.press('Enter');
    await page.getByText('Produto de teste local', { exact: true }).first().waitFor();
    assert.deepEqual(requests, ['distribution_items']);
    console.log('FIS-01 nota existente abriu sem consultar a Edge', profile);
  }
  const box = page.getByRole('checkbox', { name: /Confirmar quantidade/ });
  const qty = page.getByLabel(/Quantidade conferida/);
  const line = page.locator('article').filter({ has: box });
  assert.equal(await box.isChecked(), false);
  assert.match(await line.innerText(), /Pendente/);
  await box.check();
  assert.equal(await qty.inputValue(), '10');
  assert.match(await line.innerText(), /OK/);
  const allocations = page.locator('form ol li strong');
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  const count = (label) =>
    page.locator('article').filter({ hasText: label }).locator('strong').innerText();
  assert.equal(await count('Solicitações na prévia'), '2');
  await box.uncheck();
  assert.equal(await count('Solicitações previstas'), '2');
  assert.equal(await qty.inputValue(), '');
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  for (const value of ['0', '1.2345', '9']) {
    await qty.fill(value);
    await box.check();
    await box.uncheck();
    assert.equal(await qty.inputValue(), value);
  }
  console.log('HOM-07 restaura vazio, zero e decimal');
  assert.match(await line.innerText(), /Falta 1/);
  assert.deepEqual(await allocations.allTextContents(), ['6', '3']);
  assert.equal(
    await page
      .locator('article')
      .filter({ hasText: 'Unidades recebidas' })
      .locator('strong')
      .innerText(),
    '9',
  );
  await box.check();
  await qty.fill('11');
  assert.equal(await box.isChecked(), false);
  assert.equal(await qty.inputValue(), '11');
  assert.match(await line.innerText(), /Sobra 1/);
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  const panel = page.getByRole('region', { name: 'Pendências e divergências' });
  assert.equal(await panel.locator(':scope > div').count(), 1);
  assert.match(await panel.innerText(), /Diferença \+1/);
  assert.match(await panel.innerText(), /Excedente físico/);
  assert.match(await panel.innerText(), /Sem destinação/);
  assert.equal(await count('Itens com pendências'), '1');
  console.log('END-01');
  console.log('HOM-08 edição manual desmarca e preserva a entrada');
  console.log('HOM-09 indicadores e prévia respeitam saldos por prioridade');
  assert.equal(saved.length, 0);
  await box.check();
  await button('Salvar rascunho').click();
  await page.locator('input[type=checkbox]:not(:checked)').first().waitFor();
  assert.equal(saved.length, 1);
  assert.equal(await box.isChecked(), false);
  assert.equal(await qty.inputValue(), '10');
  await button('Finalizar conferência').click();
  await button('Cancelar').click();
  assert.equal(complete, false);
  await button('Finalizar conferência').click();
  await button('Finalizar mesmo assim').click();
  await page.getByText('Distribuição registrada', { exact: true }).waitFor();
  // The note becomes read-only before the confirmed allocations finish loading.
  await page.locator('main[aria-busy=false]').waitFor();
  assert.ok(complete);
  assert.equal(await count('Solicitações atendidas'), '2');
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  assert.ok(await box.isDisabled());
  assert.equal(await qty.isEditable(), false);
  console.log('HOM-06 rascunho sem marca e finalização somente leitura');
  const calls = requests.length;
  await page.goto(base + 'nova-conferencia');
  await input.fill(key);
  await input.press('Enter');
  await page.getByText(/Esta NF-e já foi conferida/).waitFor();
  assert.deepEqual(requests.slice(calls), ['distribution_items']);
  assert.ok(await box.isDisabled());
  console.log('F09-11 F09-12 F09-15 F09-22 F09-24');
  localMode = true;
  complete = false;
  saved = [];
  await page.goto(base + 'nova-conferencia');
  await input.fill(key);
  await input.press('Enter');
  await page.getByText(/Previsão pelo faturamento/).waitFor();
  assert.equal(await qty.getAttribute('step'), '1');
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  await box.check();
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  await box.uncheck();
  assert.deepEqual(await allocations.allTextContents(), ['6', '4']);
  await qty.fill('8');
  await button('Por cliente').click();
  assert.deepEqual(await allocations.allTextContents(), ['6', '2']);
  console.log('INT-01 INT-02 INT-03 associação explícita por nota e prévia por cliente');
  followUp = true;
  complete = true;
  saved = [];
  await page.goto(base + 'historico');
  const metric = (name) => page.getByRole('button', { name: new RegExp('^' + name) });
  const filters = page
    .locator('section')
    .filter({ has: page.getByPlaceholder('NF-e, chave ou fornecedor') })
    .last();
  await filters.getByRole('combobox').first().click();
  await page.getByRole('option', { name: 'Todo o histórico' }).click();
  await filters.getByRole('combobox').last().click();
  await page.getByRole('option', { name: 'Fixture' }).click();
  const checkRoute = async (path) => {
    await page.waitForURL(base + path);
    assert.equal(new URL(page.url()).pathname, '/' + path);
  };
  assert.equal(await page.getByLabel('Tipos de relatório').count(), 0);
  for (const label of ['Quantidade fiscal', 'Quantidade física'])
    assert.equal(await metric(label).count(), 0);
  await metric('Conferências concluídas').click();
  await checkRoute('historico');
  await button('Mostrar todas as notas').click();
  await page.getByRole('heading', { name: 'Notas fiscais', exact: true }).waitFor();
  await metric('Conferências concluídas').click();
  await page.getByRole('heading', { name: 'Conferências concluídas' }).waitFor();
  await metric('Excesso físico').click();
  await checkRoute('pendencias');
  assert.deepEqual(await page.getByRole('tab').allTextContents(), ['Divergências', 'Pendências']);
  await page.getByText('Nenhuma divergência encontrada.').waitFor();
  await metric('Divergências ativas').click();
  await page.getByText('Falta física', { exact: true }).waitFor();
  await metric('Pendências em aberto').click();
  await metric('Registrar recebimento').click();
  assert.equal(await page.getByLabel('Quantidade recebida').getAttribute('step'), '1');
  await page.getByLabel('Quantidade recebida').fill('2');
  await page.getByLabel('Observação').fill('Entrega');
  await button('Revisar recebimento').click();
  assert.equal(posted, false);
  await button('Confirmar recebimento').click();
  await page.getByText('Nenhuma solicitação pendente encontrada.').waitFor();
  await metric('Quantidade alocada 10').click();
  await checkRoute('relatorios-conferencia');
  await button('Por produto').click();
  assert.equal(await page.locator('tbody tr:has(td)').count(), 2);
  await page.getByText('Recebimento posterior', { exact: true }).waitFor();
  await page.getByText('Tinta 544 BK · 10 un.').waitFor();
  await button('Por cliente').click();
  await page.getByText('Cliente 0 · 10 un.').waitFor();
  await page.getByRole('combobox').filter({ hasText: 'Todo o histórico' }).waitFor();
  await page.getByRole('combobox').filter({ hasText: 'Fixture' }).waitFor();
  await page.getByPlaceholder('Cliente, produto, lote ou NF-e').fill('ausente');
  await page.getByText('Nenhuma alocação encontrada.').waitFor();
  await metric('Saldo pendente de solicitações').click();
  await checkRoute('pendencias');
  await page.getByPlaceholder('Produto, cliente ou fornecedor').fill('');
  await metric('Conferências concluídas').click();
  await checkRoute('historico');
  await page.getByRole('heading', { name: 'Conferências concluídas' }).waitFor();
  await metric('Pendências em aberto').click();
  await checkRoute('pendencias');
  await page.getByText('Nenhuma solicitação pendente encontrada.').waitFor();
  console.log('LATE-04 LATE-05 LATE-06 confirmação, indicadores e alocações');
  console.log('PASS FIS-01 FIS-07 FIS-09');
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(0, 480));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
