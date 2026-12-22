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
let stored = false;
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
    if (stored && name === 'invoices')
      return reply([
        {
          id: 'local',
          company_id: 'a',
          access_key: key,
          invoice_number: '123',
          status: 'imported',
          issued_at: '2026-12-01',
          supplier_id: 's',
        },
      ]);
    if (stored && name === 'invoice_items')
      return reply([
        {
          id: 'line',
          invoice_id: 'local',
          description: 'Produto de teste local',
          invoiced_quantity: 1,
          unit: 'UN',
          item_number: 1,
        },
      ]);
    if (stored && name === 'distribution_items') {
      assert.equal(new URL(req.url()).searchParams.get('invoice_id'), 'eq.local');
      requests.push(name);
      return reply([]);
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
  console.log('PASS FIS-01 FIS-07 FIS-09');
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(0, 480));
  throw e;
} finally {
  await browser.close();
  await server.close();
}
